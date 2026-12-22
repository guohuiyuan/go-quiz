package main

import (
	"bytes"
	"encoding/json"
	"net/http"
	"net/http/httptest"
	"os"
	"path/filepath"
	"strings"
	"testing"
)

func TestAccountPersistence(t *testing.T) {
	const (
		host        = "127.0.0.1:4820"
		credentials = `{"user":"local-user","password":"unit-test-only"}`
		newLogin    = `{"user":"local-user","password":"updated-test-password"}`
		secret      = "session=fixture-local-cookie"
	)
	path := filepath.Join(t.TempDir(), "test.db")
	open := func() store {
		s, err := openStore(path)
		if err != nil {
			t.Fatal(err)
		}
		return s
	}
	s := open()
	h := s.router(host)
	var session *http.Cookie
	call := func(route, body string, status int) string {
		t.Helper()
		method := "POST"
		if route == "/account/status" {
			method = "GET"
		}
		r := httptest.NewRequest(method, "http://"+host+route, strings.NewReader(body))
		r.Header.Set("X-Quiz", "1")
		if session != nil {
			r.AddCookie(session)
		}
		w := httptest.NewRecorder()
		h.ServeHTTP(w, r)
		if w.Code != status {
			t.Fatalf("%s status %d, expected %d", route, w.Code, status)
		}
		if w.Header().Get("Cache-Control") != "no-store" {
			t.Fatal("cacheable response")
		}
		if w.Header().Get("Set-Cookie") != "" {
			res := w.Result()
			defer closeTest(t, res.Body)
			session = res.Cookies()[0]
			if !session.HttpOnly || session.SameSite != http.SameSiteStrictMode || strings.Contains(session.Value, secret) {
				t.Fatal("session flags")
			}
		}
		if (route != "/account/reveal" || status != 200) && strings.Contains(w.Body.String(), secret) {
			t.Fatal("exposed cookie")
		}
		return w.Body.String()
	}
	for _, route := range []string{"/quark/login", "/quark/logout", "/quark/qr", "/quark/poll", "/account/reveal", "/account/password"} {
		call(route, credentials, 401)
	}
	call("/account/setup", `{"user":"test","password":"1234"}`, 400)
	call("/account/setup", credentials, 200)
	call("/account/setup", credentials, 409)
	req := httptest.NewRequest("POST", "http://"+host+"/account/logout", nil)
	req.AddCookie(session)
	req.Header.Set("Origin", "http://127.0.0.1:9999")
	req.Header.Set("X-Quiz", "1")
	resp := httptest.NewRecorder()
	h.ServeHTTP(resp, req)
	if resp.Code != http.StatusForbidden {
		t.Fatal("cross-origin write accepted")
	}
	mockQuarkRequests(t)
	call("/quark/login", secret, 200)
	closeTest(t, s)
	disk, err := os.ReadFile(path)
	if err != nil || bytes.Contains(disk, []byte(secret)) || bytes.Contains(disk, []byte("unit-test-only")) {
		t.Fatal("unexpected plaintext in database")
	}
	s = open()
	defer closeTest(t, s)
	h = s.router(host)
	if state := call("/account/status", "", 200); strings.Contains(state, "connected") || strings.Contains(state, "local-user") {
		t.Fatal("anonymous details")
	}
	call("/account/reveal", credentials, 401)
	call("/remote/preview", `{"url":"https://pan.quark.cn/s/abcdef123456?pwd=Ab12"}`, 401)
	call("/account/login", credentials, 200)
	if !strings.Contains(call("/account/status", "", 200), `"connected":true`) {
		t.Fatal("did not restore")
	}
	first := session
	call("/account/password", `{"password":"unit-test-only","newPassword":"updated-test-password"}`, 200)
	rotated := session
	session = first
	call("/account/reveal", newLogin, 401)
	session = rotated
	var result struct{ Cookie string }
	if json.Unmarshal([]byte(call("/account/reveal", newLogin, 200)), &result) != nil || result.Cookie != secret {
		t.Fatal("password rotation lost secret")
	}
	call("/account/logout", "", 200)
	session = rotated
	call("/account/reveal", newLogin, 401)
	call("/account/login", newLogin, 200)
	call("/quark/logout", "", 200)
	call("/account/reveal", newLogin, 409)
	call("/account/logout", "", 200)
	call("/account/login", newLogin, 200)
	if !strings.Contains(call("/account/status", "", 200), `"connected":false`) {
		t.Fatal("still saved")
	}
	call("/account/reveal", credentials, 401)
	call("/account/reveal", newLogin, 429)
	h = s.webRouter(host, false)
	call("/account/setup", credentials, 405)
	call("/quark/login", "", 405)
}
