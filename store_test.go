package main

import (
	"archive/zip"
	"bytes"
	"io"
	"net/http/httptest"
	"strings"
	"testing"
)

func TestAPI(t *testing.T) {
	s, err := openStore(":memory:")
	if err != nil {
		t.Fatal(err)
	}
	defer closeTest(t, s)
	seedTest(t, s)
	h := s.router("localhost")
	call := func(method, url, body string, trusted bool, want int) string {
		t.Helper()
		w := httptest.NewRecorder()
		r := httptest.NewRequest(method, "http://localhost"+url, strings.NewReader(body))
		if trusted {
			r.Header.Set("X-Quiz", "1")
		}
		h.ServeHTTP(w, r)
		if w.Code != want {
			t.Fatalf("%s status %d, want %d", url, w.Code, want)
		}
		return w.Body.String()
	}
	call("POST", "/state/fixture", "{}", false, 403)
	call("POST", "/remote/preview", "{}", false, 403)
	call("POST", "/remote/commit", "{}", false, 403)
	call("POST", "/pdf/fixture", "{}", false, 403)
	call("POST", "/pdf/fixture", "{}", true, 400)
	call("POST", "/pdf/fixture", `{"ids":[2,0],"layout":"portrait","part":"questions"}`, true, 400)
	rawPDF := call("POST", "/pdf/fixture", `{"ids":[2,0],"layout":"portrait"}`, true, 200)
	if !strings.HasPrefix(rawPDF, "%PDF-") {
		t.Fatal("expected PDF")
	}
	if !strings.Contains(call("GET", "/font-license", "", false, 200), "SIL OPEN FONT LICENSE") {
		t.Fatal("font license missing")
	}
	call("POST", "/state/fixture", "{", true, 400)
	call("POST", "/import", "{}", true, 400)
	call("GET", "/export/errrc-xingce/douyin", "", false, 400)
	call("POST", "/state/fixture", `{"levels":{"q1":1835},"run":{"pos":10},"history":[1],"note":"private-note"}`, true, 200)
	original := call("GET", "/bank/fixture", "", false, 200)
	call("POST", "/import", original, true, 200)
	state := call("GET", "/state/fixture", "", false, 200)
	if !strings.Contains(state, "history") || !strings.Contains(state, "run") || !strings.Contains(state, "q1") {
		t.Fatal("same file reset progress", state)
	}
	call("POST", "/import", strings.Replace(original, "测试数据fixture", "更新后的题库", 1), true, 200)
	state = call("GET", "/state/fixture", "", false, 200)
	if strings.Contains(state, "history") || strings.Contains(state, "run") || !strings.Contains(state, "q1") {
		t.Fatal(state)
	}
	for target, entry := range map[string]string{"bilibili": "bank.js", "douyin": "main.js"} {
		raw := call("GET", "/export/fixture/"+target, "", false, 200)
		z, err := zip.NewReader(bytes.NewReader([]byte(raw)), int64(len(raw)))
		if err != nil {
			t.Fatal(err)
		}
		f, err := z.Open(entry)
		if err != nil {
			t.Fatal(err)
		}
		data, err := io.ReadAll(f)
		closeTest(t, f)
		if err != nil || !bytes.Contains(data, []byte(`"rating":1835`)) || bytes.Contains(data, []byte("private-note")) || bytes.Contains(data, []byte("private-value")) {
			t.Fatal("invalid export")
		}
	}
}
func TestParseMaterial(t *testing.T) {
	qs, err := parsePaper(`模块: "数学"
试卷: "练习"
## 材料 1

<p>已知 x=3。</p>

### 第 1 题　<sub>qid 1 · 代数</sub>
x 大于 1。
- （选项）[]
**答案**：A
**官方解析**
3 > 1
---
### 第 2 题　<sub>qid 2 · 代数</sub>
选出比 x 小的数。
- **A**. 1　✅
- **B**. 2　✅
- **C**. 5
**答案**：AB
**官方解析**
1 和 2 均小于 3。`)
	if err != nil || len(qs) != 2 || qs[1].Material != "已知 x=3。" || qs[0].Options[0] != "正确" || qs[1].Options[1] != "2" || qs[1].Answer != "AB" {
		t.Fatal(qs, err)
	}
}
