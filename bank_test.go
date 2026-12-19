package main

import (
	"os"
	"strings"
	"testing"
)

func TestReal(t *testing.T) {
	p := os.Getenv("XINGCE_ZIP")
	if p == "" {
		t.Skip("set XINGCE_ZIP for full import test")
	}
	data, err := os.ReadFile(p)
	if err != nil {
		t.Fatal(err)
	}
	b, a, err := decode(data)
	ids := map[string]bool{}
	papers := map[string]bool{}
	for _, q := range b.Questions {
		ids[q.ID] = true
		papers[q.Paper] = true
		if strings.Contains(q.Stem+q.Explanation+q.Material+strings.Join(q.Options, ""), "<img") || strings.Contains(strings.Join(q.Options, ""), "✅") {
			t.Fatalf("format %s", q.ID)
		}
	}
	t.Log(len(b.Questions), len(a), len(ids), len(papers))
	if err != nil {
		t.Fatal(err)
	}
	if len(b.Questions) != 8418 || len(a) != 4595 || len(ids) != 3370 || len(papers) != 72 {
		t.Fatal("unexpected dataset version")
	}
}

func TestDeclaredCount(t *testing.T) {
	_, err := parsePaper(`模块: "数学"
试卷: "练习"
题数: "2"
### 第 1 题　<sub>qid 1 · 代数</sub>
x 大于 1。
- （选项）[]
**答案**：A
**官方解析**
3 > 1`)
	if err == nil || !strings.Contains(err.Error(), "实际解析 1 题") {
		t.Fatal(err)
	}
}
