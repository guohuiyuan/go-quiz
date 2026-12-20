package main

import (
	"archive/zip"
	"bytes"
	"encoding/base64"
	"os"
	"path/filepath"
	"strings"
	"testing"
)

func TestBooklet(t *testing.T) {
	s, err := openStore(":memory:")
	if err != nil {
		t.Fatal(err)
	}
	defer closeTest(t, s)
	seedTest(t, s)
	for name := range styles {
		data, err := s.booklet("fixture", pdfRequest{IDs: []int{0, 1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11}, Layout: name, Part: "both", Explain: true})
		if err != nil {
			t.Fatal(err)
		}
		z, err := zip.NewReader(bytes.NewReader(data), int64(len(data)))
		if err != nil || len(z.File) != 2 {
			t.Fatal("bad PDF pair", err)
		}
		if dir := os.Getenv("QUIZ_PDF_SAMPLE"); dir != "" {
			if err := os.WriteFile(filepath.Join(dir, name+".zip"), data, 0600); err != nil {
				t.Fatal(err)
			}
		}
	}
	for _, ids := range [][]int{nil, {-1}, {1, 1}, {99}} {
		if _, err = s.booklet("fixture", pdfRequest{IDs: ids, Layout: "wide", Part: "combined"}); err == nil {
			t.Fatal(ids)
		}
	}
	if file := os.Getenv("XINGCE_ZIP"); file != "" {
		data, err := os.ReadFile(file)
		if err != nil {
			t.Fatal(err)
		}
		b, err := s.install(data)
		if err != nil {
			t.Fatal(err)
		}
		var ids []int
		for i, q := range b.Questions {
			if (len(ids) < 4 && bytes.Contains([]byte(q.Stem), []byte("[img:"))) || (len(ids) < 9 && q.Section == "数量关系") || (len(ids) < 12 && q.Section == "资料分析") {
				ids = append(ids, i)
			}
		}
		t.Log(ids)
		for name := range styles {
			result, err := s.booklet(b.ID, pdfRequest{IDs: ids, Layout: name, Part: "both", Explain: true})
			if err != nil {
				t.Fatal(err)
			}
			if dir := os.Getenv("QUIZ_PDF_SAMPLE"); dir != "" {
				if err := os.WriteFile(filepath.Join(dir, "real-"+name+".zip"), result, 0600); err != nil {
					t.Fatal(err)
				}
			}
		}
	}
}

// One red pixel encoded as an Adam7 PNG.
func TestInterlacedFormula(t *testing.T) {
	raw, err := base64.StdEncoding.DecodeString("iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAFoEvQfAAAADUlEQVR4nGP4z8DwHwAFAAH/iZk9HQAAAABJRU5ErkJggg==")
	if err != nil {
		t.Fatal(err)
	}
	b := workbook{sheetStyle: styles["portrait"], title: "公式", personal: true, lookup: func(string) ([]byte, error) { return raw, nil }}
	q := Question{Stem: "[img:公式图/t.png]", Options: []string{"红", "蓝"}, Answer: "A", Section: "例题"}
	if err = b.plan([]Question{q}, false); err != nil {
		t.Fatal(err)
	}
	data, err := b.render(&b.questions, &b.answers)
	if err != nil || !bytes.Contains(data, []byte("/Image")) || raw[28] != 1 {
		t.Fatal("formula image not embedded", err)
	}
}

func TestBookletUnruledWritingSpace(t *testing.T) {
	for layout, style := range styles {
		t.Run(layout, func(t *testing.T) {
			b := workbook{sheetStyle: style}
			qs := []Question{
				{Type: "fill", Stem: "____ 加 ____", Blanks: [][]string{{"1"}, {"2"}}},
				{Type: "proof", Stem: "求证"},
				{Type: "calculation", Stem: "计算"},
				{Type: "drawing", Stem: "作图"},
				{Type: "essay", Stem: "写作"},
			}
			if err := b.plan(qs, true); err != nil {
				t.Fatal(err)
			}
			var blocks []block
			for _, p := range b.questions.pages {
				blocks = append(blocks, p.blocks...)
			}
			if len(blocks) != len(qs) {
				t.Fatalf("unexpected continuation: %d blocks", len(blocks))
			}
			for i, spaces := range []int{2, 5, 5, 10, 10} {
				rows := blocks[i].lines
				if len(rows) != spaces+1 || len(rows[0].parts) != 1 || rows[0].parts[0].text != qs[i].Stem {
					t.Fatalf("%s: stem or writing space changed", qs[i].Type)
				}
				for _, r := range rows[1:] {
					if len(r.parts) != 0 || r.height != rows[0].height {
						t.Fatalf("%s: expected empty writing space at full line height", qs[i].Type)
					}
				}
			}
		})
	}
}

func TestAnswerBookletRepeatsQuestion(t *testing.T) {
	q := Question{Material: "阅读材料", Stem: "从中选出", Options: []string{"甲项", "乙项"}, Answer: "B", Explanation: strings.Repeat("详细解析\n", 70), Section: "阅读"}
	for _, explain := range []bool{false, true} {
		b := workbook{sheetStyle: styles["wide"]}
		if err := b.plan([]Question{q}, explain); err != nil {
			t.Fatal(err)
		}
		if len(b.questions.pages) != 1 || (len(b.answers.pages) > 1) != explain {
			t.Fatalf("unexpected pagination: %d questions pages, %d answers pages", len(b.questions.pages), len(b.answers.pages))
		}
		for _, v := range []*volume{&b.questions, &b.answers} {
			var txt strings.Builder
			for _, pg := range v.pages {
				for _, item := range pg.blocks {
					for _, line := range item.lines {
						for _, part := range line.parts {
							txt.WriteString(part.text)
						}
					}
				}
			}
			got := txt.String()
			for _, s := range []string{q.Material, q.Stem, "A. 甲项", "B. 乙项"} {
				if !strings.Contains(got, s) {
					t.Fatalf("%s missing %q: %s", v.label, s, got)
				}
			}
			if strings.Contains(got, "参考答案  【B】  乙项") != (v == &b.answers) ||
				strings.Contains(got, "详细解析") != (v == &b.answers && explain) {
				t.Fatalf("incorrect answer or explanation in %s: %s", v.label, got)
			}
		}
	}
}
