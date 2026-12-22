package main

import (
	"context"
	"encoding/json"
	"fmt"
	"net/http"
	"net/http/httptest"
	"strings"
	"testing"

	"github.com/zhangjingwei/kuake_cli/sdk"
)

type transferFixture struct {
	t     *testing.T
	saves int
	owner bool
	file  quarkFile
}

func (d *transferFixture) GetShareStoken(id, code string) (map[string]any, error) {
	if id != "abcd12345678" || code != "a7Je" {
		d.t.Fatal("bad share credentials")
	}
	return map[string]any{"stoken": "ticket"}, nil
}
func (d *transferFixture) GetShareList(_, token, _ string, _, _ int, _, _ string) (map[string]any, error) {
	if token != "ticket" {
		d.t.Fatal("bad token")
	}
	return map[string]any{"list": []quarkFile{d.file}, "is_owner": d.owner}, nil
}
func (d *transferFixture) GetFileInfo(p string, _ ...bool) (*sdk.StandardResponse, error) {
	if d.owner {
		d.t.Fatal("saved own file")
	}
	if d.saves == 1 && p == "/知晴题库/abcd12345678/bank.zip" {
		return &sdk.StandardResponse{Success: true, Data: map[string]any{"fid": "saved", "size": d.file.Size}}, nil
	}
	return &sdk.StandardResponse{}, nil
}
func (d *transferFixture) CreateFolder(name, parent string) (*sdk.StandardResponse, error) {
	valid := name == quarkFolder && parent == "0" || name == "abcd12345678" && parent == quarkFolder
	if !valid {
		d.t.Fatal("bad destination")
	}
	return &sdk.StandardResponse{Success: true, Data: map[string]any{"fid": name}}, nil
}
func (d *transferFixture) SaveShareFile(id, token string, files, keys []string, dest string, all bool) (map[string]any, error) {
	if id != dest || token != "ticket" || len(files) != 1 || files[0] != d.file.ID || len(keys) != 1 || keys[0] != d.file.Token || all {
		d.t.Fatal("bad transfer")
	}
	d.saves++
	return nil, nil
}
func (d *transferFixture) GetDownloadURL(string) (string, error) {
	return "https://external.example/file", nil
}

func TestQuarkTransfer(t *testing.T) {
	ctx := context.Background()
	const raw = "https://pan.quark.cn/s/abcd12345678?pwd=a7Je"
	id, code, err := parseQuark(raw, "")
	if err != nil {
		t.Fatal(err)
	}
	for _, url := range []string{"https://pan.quark.cn.example/s/abcdef", "http://pan.quark.cn/s/abcdef", raw + "1", "https://pan.quark.cn/s/../../etc"} {
		if _, _, err := parseQuark(url, ""); err == nil {
			t.Fatal(url)
		}
	}
	d := &transferFixture{t: t, file: quarkFile{Name: "bank.zip", ID: "original", Token: "ft", Size: 100}}
	for range 2 {
		file, err := quarkSource(ctx, d, id, code)
		if err != nil || file.ID != "saved" || d.saves != 1 {
			t.Fatal("transfer or reuse", err)
		}
	}
	d.owner = true
	file, err := quarkSource(ctx, d, id, code)
	if err != nil || file.ID != "original" {
		t.Fatal("self share", err)
	}
	if _, err := downloadQuark(ctx, d, "test=only", raw, ""); err == nil {
		t.Fatal("untrusted host")
	}
	d.file.Name = "../bank.zip"
	if _, err := quarkSource(ctx, d, id, code); err == nil {
		t.Fatal("invalid path")
	}
}

func mockQuarkRequests(t *testing.T) {
	data := testData("quark", 3)
	transport := http.DefaultTransport
	t.Cleanup(func() { http.DefaultTransport = transport })
	http.DefaultTransport = transportFunc(func(r *http.Request) (*http.Response, error) {
		var body string
		switch r.URL.Path {
		case "/account/info":
			return testReply(`{"success":true,"data":{"nickname":"demo"}}`), nil
		case "/1/clouddrive/member":
			body = `{}`
		case "/1/clouddrive/share/sharepage/token":
			body = `{"stoken":"abc"}`
		case "/1/clouddrive/share/sharepage/detail":
			body = fmt.Sprintf(`{"is_owner":true,"list":[{"fid":"12345678901234567890123456789012","file_name":"bank.json","size":%d}]}`, len(data))
		case "/1/clouddrive/file/download":
			body = `[{"download_url":"https://download.quark.cn/test"}]`
		case "/test":
			if r.Header.Get("Cookie") != "session=dummy" {
				t.Fatal("missing auth")
			}
			return testReply(string(data)), nil
		default:
			t.Fatalf("unexpected path %s", r.URL.Path)
		}
		return testReply(`{"code":0,"status":200,"data":` + body + `}`), nil
	})
}

func TestQuarkLocalImport(t *testing.T) {
	s, err := openStore(":memory:")
	if err != nil {
		t.Fatal(err)
	}
	defer closeTest(t, s)
	mockQuarkRequests(t)
	host := "127.0.0.1:4390"
	handler := s.router(host)
	var session *http.Cookie
	call := func(route, body string, status int) string {
		t.Helper()
		w := httptest.NewRecorder()
		r := httptest.NewRequest("POST", "http://"+host+route, strings.NewReader(body))
		r.Header.Set("X-Quiz", "1")
		if session != nil {
			r.AddCookie(session)
		}
		handler.ServeHTTP(w, r)
		if status == 200 && route == "/account/setup" {
			res := w.Result()
			defer closeTest(t, res.Body)
			session = res.Cookies()[0]
		}
		if w.Code != status || strings.Contains(w.Body.String(), "dummy") {
			t.Fatalf("%s %d %.180s", route, w.Code, w.Body.String())
		}
		return w.Body.String()
	}
	call("/quark/login", "Cookie: session=dummy", 401)
	call("/account/setup", `{"user":"test","password":"local-test-password"}`, 200)
	call("/quark/login", "Cookie: session=dummy", 200)
	const body = `{"url":"https://pan.quark.cn/s/abcdef123456?pwd=Ab12"`
	call("/remote/preview", body+`,"mirror":"https://example.org/"}`, 403)
	var preview remotePreview
	if json.Unmarshal([]byte(call("/remote/preview", body+"}", 200)), &preview) != nil || len(preview.Choices) != 1 || preview.Choices[0].ID != "quark" {
		t.Fatal("preview")
	}
	commit := func(token string, want string) {
		t.Helper()
		var result []importResult
		raw := call("/import/commit", fmt.Sprintf(`{"token":%q,"all":true}`, token), 200)
		if json.Unmarshal([]byte(raw), &result) != nil || len(result) != 1 || result[0].Status != want {
			t.Fatal(raw)
		}
	}
	commit(preview.Token, "new")
	const state = `{"run":{"pos":2},"history":[1],"levels":{"q1":1800}}`
	if _, err = s.Exec("UPDATE banks SET state=? WHERE id='quark'", state); err != nil {
		t.Fatal(err)
	}
	// A local copy and a share must resolve to the same bank, even without a session.
	loggedIn := session
	session = nil
	input := string(testData("quark", 3))
	stage := func(path, data, want string) string {
		t.Helper()
		var p remotePreview
		if json.Unmarshal([]byte(call(path, data, 200)), &p) != nil || len(p.Choices) != 1 || p.Choices[0].Status != want || p.Choices[0].ID != "quark" {
			t.Fatal("unexpected classification", path, want)
		}
		return p.Token
	}
	commit(stage("/import/preview", input, "same"), "same")
	session = loggedIn
	commit(stage("/remote/preview", body+"}", "same"), "same")
	changed := stage("/import/preview", strings.Replace(input, "测试数据", "新版", 1), "replace")
	check := func(expected string) {
		t.Helper()
		var got string
		var count int
		if err := s.QueryRow("SELECT count(*),state FROM banks").Scan(&count, &got); err != nil || count != 1 || got != expected {
			t.Fatal(count, got, err)
		}
	}
	check(state)
	commit(changed, "replace")
	check(`{"levels":{"q1":1800}}`)
	stage("/remote/preview", body+"}", "replace")
	check(`{"levels":{"q1":1800}}`)
	call("/quark/logout", "", 200)
	call("/remote/preview", body+"}", 401)
	host = "quiz.example"
	handler = s.router(host)
	call("/remote/preview", body+"}", 403)
}
