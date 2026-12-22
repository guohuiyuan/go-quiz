package main

import (
	"archive/zip"
	"bytes"
	"context"
	"encoding/json"
	"fmt"
	"net/http"
	"net/http/httptest"
	"net/url"
	"strings"
	"testing"
)

func TestPublicLinks(t *testing.T) {
	for _, tc := range []struct{ in, mirror, want, folder string }{
		{"github.com/a/b.git", "", "https://github.com/a/b/archive/HEAD.zip", ""},
		{"https://github.com/a/b/tree/dev/math/2025", ghProxy, ghProxy + "https://github.com/a/b/archive/dev.zip", "math/2025"},
		{"https://github.com/a/b/blob/main/bank%20one.json?raw=true#readme", "https://proxy.example.org/download", "https://proxy.example.org/download/https://raw.githubusercontent.com/a/b/main/bank%20one.json", ""},
		{ghProxy + "https://github.com/a/b/blob/main/q.zip", "", ghProxy + "https://raw.githubusercontent.com/a/b/main/q.zip", ""},
		{"https://raw.githubusercontent.com/a/b/main/q.json", "", "https://raw.githubusercontent.com/a/b/main/q.json", ""},
		{"https://github.com/a/b/releases/download/v1/bank.zip", "", "https://github.com/a/b/releases/download/v1/bank.zip", ""},
		{"https://gitee.com/a/b/tree/master/题库", ghProxy, "https://gitee.com/a/b/repository/archive/master.zip", "题库"},
		{"https://gitee.com/a/b/blob/main/quiz.json", ghProxy, "https://gitee.com/a/b/raw/main/quiz.json", ""},
	} {
		got, err := resolveLink(tc.in, tc.mirror)
		if err != nil || got.download != tc.want || got.folder != tc.folder {
			t.Errorf("%s => %+v (%v)", tc.in, got, err)
		}
	}
	for _, in := range []string{"http://github.com/a/b", "https://github.com.evil.example/a/b", "https://user:pw@github.com/a/b", "https://gitee.com/a/b/blob/dev/%2e%2e/q.json", "https://github.com/a/b/blob/main/other.exe", "https://github.com:8443/a/b", "file:///C:/foo.json"} {
		if _, err := resolveLink(in, ""); err == nil {
			t.Errorf("accepted %s", in)
		}
	}
	for _, prefix := range []string{"http://mirror.example.org", "https://localhost/", "https://127.0.0.1/", "https://foo.bar/?secret=x", "https://user@foo.bar/"} {
		if _, err := resolveLink("github.com/a/b", prefix); err == nil {
			t.Errorf("accepted %s", prefix)
		}
	}
	for _, addr := range []string{"[::1]:443", "[::ffff:127.0.0.1]:443", "10.1.2.3:443", "169.254.169.254:443", "100.64.1.2:443", "192.168.0.1:443", "[fc00::2]:443"} {
		if publicAddress(addr) {
			t.Errorf("local address %s accepted", addr)
		}
	}
	for _, target := range []string{"https://example.org", "https://127.0.0.1", "http://github.com", "https://github.com:9999/"} {
		u, _ := url.Parse(target)
		if redirectAllowed(u, "github.com") {
			t.Errorf("redirect allowed %s", target)
		}
	}
}

func TestGiteeTreeFallback(t *testing.T) {
	link, err := resolveLink("https://gitee.com/a/repo/tree/master/math", ghProxy)
	if err != nil {
		t.Fatal(err)
	}
	calls := 0
	fetch := func(_ context.Context, l remoteLink, limit int64) ([]byte, error) {
		calls++
		switch l.download {
		case "https://gitee.com/a/repo/repository/archive/master.zip":
			return []byte("<html>download</html>"), nil
		case "https://gitee.com/api/v5/repos/a/repo/git/trees/master?recursive=1":
			return []byte(`{"tree":[{"type":"blob","path":"other/file.json"},{"type":"blob","path":"math/../bad.json"},{"type":"blob","path":"math/set 1.json","size":123}]}`), nil
		case "https://gitee.com/a/repo/raw/master/math/set%201.json":
			return testData("other", 3), nil
		}
		t.Fatalf("unexpected %q", l.download)
		return nil, nil
	}
	s, err := openStore(":memory:")
	if err != nil {
		t.Fatal(err)
	}
	defer closeTest(t, s)
	seedTest(t, s)
	opts, err := s.remoteOptions(context.Background(), link, fetch)
	if err != nil || len(opts) != 1 || opts[0].ID != "other" || opts[0].Count != 3 || calls != 3 {
		t.Fatalf("failed tree lookup %d %v", calls, err)
	}
	if b, err := s.installOption(opts[0]); err != nil || len(b.Questions) != 3 {
		t.Fatal("install", err)
	}
}

func TestRemotePreview(t *testing.T) {
	s, err := openStore(":memory:")
	if err != nil {
		t.Fatal(err)
	}
	defer closeTest(t, s)
	seedTest(t, s)
	original := testData("fixture", 12)
	newBank := bytes.Replace(original, []byte(`"fixture"`), []byte(`"new-bank"`), 1)
	var buf bytes.Buffer
	z := zip.NewWriter(&buf)
	for _, f := range []struct {
		name string
		data []byte
	}{
		{"repo-main/package.json", []byte("{}")},
		{"repo-main/a.json", original},
		{"repo-main/subdir/b.json", newBank},
		{"repo-main/../hidden.json", original},
	} {
		w, err := z.Create(f.name)
		if err != nil {
			t.Fatal(err)
		}
		if _, err = w.Write(f.data); err != nil {
			t.Fatal(err)
		}
	}
	if err = z.Close(); err != nil {
		t.Fatal(err)
	}
	subset, err := discoverBanks(context.Background(), buf.Bytes(), "subdir")
	if err != nil || len(subset) != 1 || subset[0].ID != "new-bank" {
		t.Fatal("bad folder filter", err)
	}
	data := buf.Bytes()
	calls := 0
	mux := http.NewServeMux()
	s.remoteRoutes(mux, func(_ context.Context, link remoteLink, limit int64) ([]byte, error) {
		calls++
		if limit != maxRemote || link.download != ghProxy+"https://github.com/a/b/archive/HEAD.zip" {
			t.Fatalf("bad request %+v", link)
		}
		return data, nil
	}, nil)
	call := func(endpoint, body string, code int) string {
		t.Helper()
		req := httptest.NewRequest("POST", "/remote/"+endpoint, strings.NewReader(body))
		req.Header.Set("X-Quiz", "1")
		w := httptest.NewRecorder()
		mux.ServeHTTP(w, req)
		if w.Code != code {
			t.Fatalf("%s status=%d, body=%s", endpoint, w.Code, w.Body.String())
		}
		return w.Body.String()
	}
	read := func() remotePreview {
		t.Helper()
		var p remotePreview
		body := call("preview", `{"url":"github.com/a/b","mirror":"https://gh-proxy.com/"}`, 200)
		if json.Unmarshal([]byte(body), &p) != nil || p.Token == "" || strings.Contains(body, "questions") {
			t.Fatalf("bad preview: %.300s", body)
		}
		return p
	}
	commit := func(token string, index, code int) string {
		t.Helper()
		return call("commit", fmt.Sprintf(`{"token":%q,"index":%d}`, token, index), code)
	}
	p := read()
	if len(p.Choices) != 2 || p.Choices[0].Status != "same" || p.Choices[1].Status != "new" || p.Choices[1].Unique != 12 {
		t.Fatal("bad choices")
	}
	var n int
	if err = s.QueryRow("SELECT count(*) FROM banks WHERE id='new-bank'").Scan(&n); err != nil || n != 0 {
		t.Fatal("preview changed db")
	}
	commit("bad", 1, 409)
	commit(p.Token, -1, 409)
	data = original
	if id := commit(p.Token, 1, 200); id != "new-bank" || calls != 1 {
		t.Fatal("wrong version", id, calls)
	}
	commit(p.Token, 1, 409)
	var mirror string
	if err = s.QueryRow("SELECT v FROM preference WHERE k='github-mirror'").Scan(&mirror); err != nil || mirror != ghProxy {
		t.Fatal("mirror not remembered")
	}
	const state = `{"run":{"pos":1},"history":[1],"levels":{"q1":1700}}`
	if _, err = s.Exec("UPDATE banks SET state=? WHERE id='fixture'", state); err != nil {
		t.Fatal(err)
	}
	check := func(want string) {
		t.Helper()
		var got string
		if err := s.QueryRow("SELECT state FROM banks WHERE id='fixture'").Scan(&got); err != nil || got != want {
			t.Fatalf("state=%s %v", got, err)
		}
	}
	commit(read().Token, 0, 200)
	check(state)
	data = buf.Bytes()
	p = read()
	all := fmt.Sprintf(`{"token":%q,"all":true}`, p.Token)
	call("commit", fmt.Sprintf(`{"token":%q,"index":0,"all":true}`, p.Token), 400)
	var merged []importResult
	if err := json.Unmarshal([]byte(call("commit", all, 200)), &merged); err != nil || len(merged) != 2 || merged[0].Status != "same" || merged[1].Status != "same" || merged[0].Unique != 12 {
		t.Fatalf("%v %+v", err, merged)
	}
	call("commit", all, 409)
	check(state)
	data = bytes.Replace(original, []byte("测试数据"), []byte("新版"), 1)
	p = read()
	if p.Choices[0].Status != "replace" {
		t.Fatal("missing replacement warning")
	}
	check(state)
	commit(p.Token, 0, 200)
	check(`{"levels":{"q1":1700}}`)
	p = read()
	if _, err = s.install(original); err != nil {
		t.Fatal(err)
	}
	commit(p.Token, 0, 400)
	data = []byte("<html>not a zip</html>")
	call("preview", `{"url":"github.com/a/b","mirror":"https://gh-proxy.com/"}`, 400)
}

func TestInstallAll(t *testing.T) {
	s, err := openStore(":memory:")
	if err != nil {
		t.Fatal(err)
	}
	defer closeTest(t, s)
	seedTest(t, s)
	raw := testData("fixture", 12)
	makeBank := func(id string) bankOption {
		b, err := inspectBank(bytes.Replace(raw, []byte(`"fixture"`), []byte(`"`+id+`"`), 1), id+".json")
		if err != nil {
			t.Fatal(err)
		}
		b.Status = "new"
		return b
	}
	a, b, c := makeBank("first"), makeBank("second"), makeBank("third")
	other := b
	other.digest[0] ^= 1
	res := s.installAll([]bankOption{a, a, b, c, other})
	if len(res) != 3 || res[0].Status != "new" || res[1].Error == "" || res[2].Status != "new" {
		t.Fatalf("%+v", res)
	}
	var n int
	if err := s.QueryRow("SELECT count(*) FROM banks WHERE id IN ('first','third')").Scan(&n); err != nil || n != 2 {
		t.Fatal(n, err)
	}
	if err := s.QueryRow("SELECT count(*) FROM banks WHERE id='second'").Scan(&n); err != nil || n != 0 {
		t.Fatal(n, err)
	}
	// A stale preview must not replace an existing row on a second import.
	res = s.installAll([]bankOption{a, b})
	if res[0].Error == "" || res[1].Status != "new" {
		t.Fatalf("%+v", res)
	}
}

func TestGiteeRootImportsNestedBanks(t *testing.T) {
	s, err := openStore(":memory:")
	if err != nil {
		t.Fatal(err)
	}
	defer closeTest(t, s)
	seedTest(t, s)
	link, err := resolveLink("https://gitee.com/u/banks", ghProxy)
	if err != nil {
		t.Fatal(err)
	}
	opts, err := s.remoteOptions(context.Background(), link, func(_ context.Context, l remoteLink, limit int64) ([]byte, error) {
		switch l.download {
		case "https://gitee.com/u/banks/repository/archive/HEAD.zip":
			return []byte("<html>download</html>"), nil
		case "https://gitee.com/api/v5/repos/u/banks/git/trees/HEAD?recursive=1":
			return []byte(`{"tree":[{"type":"blob","path":"one.json"},{"type":"blob","path":"level1/level2/other.json"}]}`), nil
		case "https://gitee.com/u/banks/raw/HEAD/one.json":
			return testData("fixture", 12), nil
		case "https://gitee.com/u/banks/raw/HEAD/level1/level2/other.json":
			return testData("other", 3), nil
		default:
			t.Fatalf("unexpected URL %s", l.download)
			return nil, nil
		}
	})
	if err != nil || len(opts) != 2 {
		t.Fatal(err, len(opts))
	}
	for _, v := range s.installAll(opts) {
		if v.Status != "same" || v.Unique == 0 {
			t.Fatal(v)
		}
	}
}
