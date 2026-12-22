package main

import (
	"bytes"
	"encoding/base64"
	"github.com/xuri/excelize/v2"
	"os"
	"path/filepath"
	"strings"
	"testing"
)

func TestExcelTemplate(t *testing.T) {
	if _, err := parseExcel(workbookTemplate); err == nil || !strings.Contains(err.Error(), "第 4 行") {
		t.Fatal(err)
	}
	f, err := excelize.OpenReader(bytes.NewReader(workbookTemplate))
	if err != nil {
		t.Fatal(err)
	}
	defer closeTestWorkbook(t, f)
	for i := 4; i <= 10; i++ {
		for j := range excelHeaders {
			cell, err := excelize.CoordinatesToCellName(j+1, i)
			if err != nil {
				t.Fatal(err)
			}
			value, err := f.GetCellValue("示例", cell)
			if err != nil {
				t.Fatal(err)
			}
			if err = f.SetCellStr("题目", cell, value); err != nil {
				t.Fatal(err)
			}
		}
	}
	read := func() (excelDraft, error) {
		buf, err := f.WriteToBuffer()
		if err != nil {
			t.Fatal(err)
		}
		return parseExcel(buf.Bytes())
	}
	if _, err = read(); err == nil || !strings.Contains(err.Error(), "第 9 行") {
		t.Fatalf("missing sound: %v", err)
	}
	if _, err = f.NewSheet(soundSheet); err != nil {
		t.Fatal(err)
	}
	if err = f.SetSheetRow(soundSheet, "A1", &[]string{"图书馆.mp3", base64.StdEncoding.EncodeToString([]byte{255, 251, 144, 0, 0, 0, 0, 0, 0, 0, 0, 0})}); err != nil {
		t.Fatal(err)
	}
	d, err := read()
	if err != nil {
		t.Fatal(err)
	}
	qs := d.Bank.Questions
	if len(qs) != 7 || len(d.Audio) != 1 || d.Audio[0].Name != "图书馆.mp3" || d.Audio[0].Row != 9 || qs[2].Answer != "A" || len(qs[3].Blanks) != 2 || qs[5].Audio[0] != d.Audio[0].Path || qs[5].Points != 2 || qs[6].Rating != 1200 {
		t.Fatal(d)
	}
	if err = f.SetCellStr("题目", "K5", "5000"); err != nil {
		t.Fatal(err)
	}
	if err = f.SetCellStr("题目", "O9", "../bad.mp3"); err != nil {
		t.Fatal(err)
	}
	if _, err = read(); err == nil || !strings.Contains(err.Error(), "第 5 行") || !strings.Contains(err.Error(), "第 9 行") {
		t.Fatal(err)
	}
	if err = f.SetCellFormula("题目", "C4", "=1+1"); err != nil {
		t.Fatal(err)
	}
	if _, err = read(); err == nil || !strings.Contains(err.Error(), "C4") {
		t.Fatal(err)
	}
}
func closeTestWorkbook(t *testing.T, f *excelize.File) {
	t.Helper()
	if err := f.Close(); err != nil {
		t.Error(err)
	}
}

func TestListeningWorkbook(t *testing.T) {
	root := t.TempDir()
	audio := filepath.Join(root, "校园.wav")
	wav := append(tinyWave(), bytes.Repeat([]byte{7}, 50000)...)
	if err := os.WriteFile(audio, wav, 0600); err != nil {
		t.Fatal(err)
	}
	name, err := listeningTemplate([]string{audio})
	if err != nil {
		t.Fatal(err)
	}
	next, err := listeningTemplate([]string{audio})
	if err != nil || next == name {
		t.Fatal("generated template overwritten", err)
	}
	f, err := excelize.OpenFile(name)
	if err != nil {
		t.Fatal(err)
	}
	defer closeTestWorkbook(t, f)
	if err = f.SetSheetRow("题目", "A4", &[]string{"判断", "地点在校园", "对"}); err != nil {
		t.Fatal(err)
	}
	buf, err := f.WriteToBuffer()
	if err != nil {
		t.Fatal(err)
	}
	d, err := parseExcel(buf.Bytes())
	if err != nil {
		t.Fatal(err)
	}
	if len(d.Audio) != 1 || !bytes.Equal(d.assets[d.Audio[0].Path], wav) {
		t.Fatal("audio mismatch")
	}
	if _, err = listeningTemplate([]string{audio, audio}); err == nil {
		t.Fatal("duplicate file accepted")
	}
}
