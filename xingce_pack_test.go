package main

import (
	"archive/zip"
	"bytes"
	"encoding/json"
	"os"
	"reflect"
	"testing"
)

func TestPaperVariants(t *testing.T) {
	q := Question{ID: "1", Paper: "A", Material: "one"}
	r := q
	r.Paper = "B"
	u := q
	u.Paper = "C"
	u.Material = "two"
	original := []Question{q, r, u}
	p := appBank{Bank: Bank{Questions: original}}
	p.compact()
	if len(p.Questions) != 2 || len(p.Entries) != 3 {
		t.Fatal("lost variant or duplicate")
	}
	for i, pair := range p.Entries {
		got := p.Questions[pair[0]]
		got.Paper = p.Papers[pair[1]]
		if !reflect.DeepEqual(got, original[i]) {
			t.Fatal("incorrect paper mapping")
		}
	}
}

func TestConvertedBank(t *testing.T) {
	file := os.Getenv("XINGCE_ZIP")
	if file == "" {
		t.Skip("set XINGCE_ZIP for the upstream round trip")
	}
	source, err := os.ReadFile(file)
	if err != nil {
		t.Fatal(err)
	}
	s, err := openStore(":memory:")
	if err != nil {
		t.Fatal(err)
	}
	defer closeTest(t, s)
	want, err := s.install(source)
	if err != nil {
		t.Fatal(err)
	}
	if _, err = s.export(personal, "bilibili"); err == nil {
		t.Fatal("unexpected unrestricted export")
	}
	if _, err = s.Exec(`UPDATE banks SET state='{"data":{"q":{"note":"PRIVATE_TEST_NOTE"}}}' WHERE id=?`, personal); err != nil {
		t.Fatal(err)
	}
	data, err := s.buildPackage(personal, "bank", true)
	if err != nil {
		t.Fatal(err)
	}
	got, assets, err := decode(data)
	if err != nil || len(assets) != 4595 || !reflect.DeepEqual(got, want) {
		t.Fatal("bank round trip", err)
	}
	z, err := zip.NewReader(bytes.NewReader(data), int64(len(data)))
	if err != nil || len(z.File) != len(assets)+2 {
		t.Fatal("unexpected data in archive", err)
	}
	body, _ := json.Marshal(got)
	if bytes.Contains(body, []byte("PRIVATE_TEST_NOTE")) {
		t.Fatal("note leaked")
	}
	for name, img := range assets {
		var raw []byte
		if err = s.QueryRow("SELECT body FROM assets WHERE name=?", name).Scan(&raw); err != nil || !bytes.Equal(raw, img) {
			t.Fatal("image mismatch", name, err)
		}
	}
}
