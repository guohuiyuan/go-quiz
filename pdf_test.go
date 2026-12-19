package main

import (
	"archive/zip"
	"bytes"
	"os"
	"path/filepath"
	"testing"
)

func TestBooklet(t *testing.T) {
	s, err := openStore(":memory:")
	if err != nil {
		t.Fatal(err)
	}
	defer s.Close()
	for name := range styles {
		data, err := s.booklet("aptitude", pdfRequest{IDs: []int{0, 1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11}, Layout: name, Part: "both", Explain: true})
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
		if _, err = s.booklet("aptitude", pdfRequest{IDs: ids, Layout: "wide", Part: "questions"}); err == nil {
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
