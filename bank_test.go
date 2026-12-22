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
	expanded, e := b.paperQuestions()
	if e != nil {
		t.Fatal(e)
	}
	for _, q := range expanded {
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
	if len(expanded) != 8418 || (b.PaperIndex != nil && len(b.Questions) != 3370) || len(a) != 4595 || len(ids) != 3370 || len(papers) != 72 {
		t.Fatal("unexpected dataset version")
	}
}

func TestPaperIndex(t *testing.T) {
	b := Bank{ID: personal, Questions: []Question{{ID: "q1", Paper: "甲", OCRSource: "甲.md", Material: "原材料"}},
		PaperIndex: []PaperPart{
			{Paper: "甲", OCRSource: "甲.md", IDs: []string{"q1"}},
			{Paper: "乙", OCRSource: "乙.md", IDs: []string{"q1"}, Materials: map[string]string{"q1": ""}},
			{Paper: "丙", OCRSource: "丙.md", IDs: []string{"q1"}, Materials: map[string]string{"q1": "另一份材料"}},
		}}
	qs, err := b.paperQuestions()
	if err != nil || len(qs) != 3 || qs[0].Material != "原材料" || qs[1].Material != "" || qs[2].Material != "另一份材料" || qs[2].OCRSource != "丙.md" || qs[2].Paper != "丙" {
		t.Fatal(qs, err)
	}
	for _, ids := range [][]string{{"q1", "q1"}, {"missing"}, nil} {
		b.PaperIndex[1].IDs = ids
		if _, err = b.paperQuestions(); err == nil {
			t.Errorf("accepted invalid references %v", ids)
		}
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
