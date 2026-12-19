package main

import (
	"net/http"
	"net/http/httptest"
	"testing"
)

func TestMirrorReadErrors(t *testing.T) {
	s, err := openStore(":memory:")
	if err != nil {
		t.Fatal(err)
	}
	defer closeTest(t, s)
	h := s.router("localhost")
	check := func(code int, body string) {
		t.Helper()
		w := httptest.NewRecorder()
		h.ServeHTTP(w, httptest.NewRequest("GET", "http://localhost/remote/settings", nil))
		if w.Code != code || w.Body.String() != body {
			t.Fatalf("unexpected settings %d %q", w.Code, w.Body.String())
		}
	}
	check(http.StatusOK, "{\"mirror\":\"\"}\n")
	s.rememberMirror("https://mirror.example.org/")
	check(http.StatusOK, "{\"mirror\":\"https://mirror.example.org/\"}\n")
	if _, err := s.Exec("DROP TABLE preference"); err != nil {
		t.Fatal(err)
	}
	check(http.StatusInternalServerError, "无法读取镜像设置\n")
}
