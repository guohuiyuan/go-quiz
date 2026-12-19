package main

import (
	"archive/zip"
	"bytes"
	"encoding/base64"
	"os"
	"path/filepath"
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
		if _, err = s.booklet("fixture", pdfRequest{IDs: ids, Layout: "wide", Part: "questions"}); err == nil {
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
	data, err := b.render(false)
	if err != nil || !bytes.Contains(data, []byte("/Image")) || raw[28] != 1 {
		t.Fatal("formula image not embedded", err)
	}
}
