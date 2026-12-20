package main

import (
	"archive/zip"
	"bytes"
	"context"
	"encoding/json"
	"image"
	"image/color"
	"image/png"
	"net/http/httptest"
	"testing"
)

func pictureFixture(t *testing.T, id, name string, red uint8, extra string) []byte {
	t.Helper()
	var b Bank
	if err := json.Unmarshal(testData(id, 1), &b); err != nil {
		t.Fatal(err)
	}
	q := &b.Questions[0]
	q.Material = "[img:" + name + "]"
	q.Stem += " " + q.Material
	q.Options[1] = q.Material
	q.Explanation = q.Material
	raw, _ := json.Marshal(b)
	var data, art bytes.Buffer
	im := image.NewRGBA(image.Rect(0, 0, 120, 42))
	im.Set(4, 4, color.RGBA{red, 0, 0, 255})
	if err := png.Encode(&art, im); err != nil {
		t.Fatal(err)
	}
	z := zip.NewWriter(&data)
	for _, entry := range []struct {
		key string
		val []byte
	}{{"bank.json", raw}, {"LICENSE", []byte(b.License)}, {name, art.Bytes()}, {extra, []byte("bad")}} {
		if entry.key != "" {
			if err := addFile(z, entry.key, entry.val); err != nil {
				t.Fatal(err)
			}
		}
	}
	if err := z.Close(); err != nil {
		t.Fatal(err)
	}
	return data.Bytes()
}
func TestIllustratedImport(t *testing.T) {
	s, err := openStore(":memory:")
	if err != nil {
		t.Fatal(err)
	}
	defer closeTest(t, s)
	const img = "images/plot.png"
	first := pictureFixture(t, "alpha", img, 10, "")
	second := pictureFixture(t, "beta", img, 20, "")
	for _, src := range [][]byte{first, second} {
		if _, err = s.install(src); err != nil {
			t.Fatal(err)
		}
	}
	get := func(id string, code int) []byte {
		r := httptest.NewRequest("GET", "http://localhost/img/"+id+"/"+img, nil)
		w := httptest.NewRecorder()
		s.router("localhost").ServeHTTP(w, r)
		if w.Code != code {
			t.Fatal(id, w.Code)
		}
		return w.Body.Bytes()
	}
	a, b := get("alpha", 200), get("beta", 200)
	if bytes.Equal(a, b) {
		t.Fatal("cross-bank collision")
	}
	for _, target := range []string{"bank", "bilibili", "douyin"} {
		data, e := s.export("alpha", target)
		if e != nil {
			t.Fatal(e)
		}
		if target == "bank" {
			_, assets, e := decode(data)
			if e != nil || !bytes.Equal(a, assets[img]) {
				t.Fatal(e, "bad archive")
			}
		} else {
			z, e := zip.NewReader(bytes.NewReader(data), int64(len(data)))
			if e != nil {
				t.Fatal(e)
			}
			if _, e = z.Open("img/0000.png"); e != nil {
				t.Fatal(e)
			}
		}
	}
	bank, e := s.exportBank("alpha")
	if e != nil {
		t.Fatal(e)
	}
	raw, _ := json.Marshal(bank)
	if _, _, e = decode(raw); e == nil {
		t.Fatal("missing assets accepted")
	}
	if _, ok, e := s.miniTool(bank, 1); e != nil || !ok {
		t.Fatal(e)
	}
	for _, part := range []string{"combined", "answers"} {
		if _, e = s.booklet("alpha", pdfRequest{IDs: []int{0}, Layout: "portrait", Part: part, Explain: true}); e != nil {
			t.Fatal(e)
		}
	}
	for _, tc := range []struct {
		red    uint8
		status string
	}{{10, "same"}, {33, "replace"}} {
		src := pictureFixture(t, "alpha", img, tc.red, "")
		opts, e := s.remoteOptions(context.Background(), remoteLink{}, func(context.Context, remoteLink, int64) ([]byte, error) { return src, nil })
		if e != nil || len(opts) != 1 || opts[0].Status != tc.status {
			t.Fatal(e, tc.status)
		}
	}
	for _, bad := range [][]byte{pictureFixture(t, "alpha", "images/../plot.png", 1, ""), pictureFixture(t, "alpha", "images/plot.jpg", 2, ""), pictureFixture(t, "alpha", img, 3, img), pictureFixture(t, "alpha", img, 4, "images/unrelated.png"), pictureFixture(t, "alpha", "https://example.org/p.png", 5, "")} {
		if _, e = s.install(bad); e == nil {
			t.Fatal("invalid archive accepted")
		}
	}
	if !bytes.Equal(get("alpha", 200), a) {
		t.Fatal("bad import replaced valid images")
	}
	if _, e = s.install(testData("alpha", 1)); e != nil {
		t.Fatal(e)
	}
	get("alpha", 404)
	if !bytes.Equal(get("beta", 200), b) {
		t.Fatal("unrelated images deleted")
	}
}
