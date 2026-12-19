package main

import (
	"archive/zip"
	"bytes"
	"encoding/base64"
	"fmt"
	"image"
	"image/png"
	"io/fs"
	"strings"
	"testing"
)

func TestMiniImageBudget(t *testing.T) {
	s, err := openStore(":memory:")
	if err != nil {
		t.Fatal(err)
	}
	defer closeTest(t, s)
	var img bytes.Buffer
	if err := png.Encode(&img, image.NewRGBA(image.Rect(0, 0, 2, 2))); err != nil {
		t.Fatal(err)
	}
	var stem strings.Builder
	for i := 0; i < miniImageFiles+3; i++ {
		name := fmt.Sprintf("公式图/%04d.png", i)
		fmt.Fprintf(&stem, "[img:%s]", name)
		if _, err = s.Exec("INSERT INTO assets VALUES(?,?)", name, img.Bytes()); err != nil {
			t.Fatal(err)
		}
	}
	b := Bank{ID: personal, Questions: []Question{{ID: "q", Stem: stem.String()}}}
	data, ok, err := s.miniTool(b, 1)
	if err != nil || !ok {
		t.Fatal("miniTool", err)
	}
	z, err := zip.NewReader(bytes.NewReader(data), int64(len(data)))
	if err != nil {
		t.Fatal(err)
	}
	if len(z.File) != miniFileBudget {
		t.Fatal("files", len(z.File))
	}
	raw, err := fs.ReadFile(z, "bank.js")
	if err != nil {
		t.Fatal(err)
	}
	uri := "data:image/png;base64," + base64.StdEncoding.EncodeToString(img.Bytes())
	if bytes.Count(raw, []byte(uri)) != 3 {
		t.Fatal("inline images missing or changed")
	}
}
