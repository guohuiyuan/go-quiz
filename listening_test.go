package main

import (
	"archive/zip"
	"bytes"
	"crypto/sha256"
	"encoding/binary"
	"encoding/json"
	"fmt"
	"net/http/httptest"
	"testing"
)

func tinyWave() []byte {
	data := append([]byte("RIFF\x28\x00\x00\x00WAVEfmt \x10\x00\x00\x00\x01\x00\x01\x00"), make([]byte, 12)...)
	binary.LittleEndian.PutUint32(data[24:], 8000)
	binary.LittleEndian.PutUint32(data[28:], 8000)
	binary.LittleEndian.PutUint16(data[32:], 1)
	binary.LittleEndian.PutUint16(data[34:], 8)
	return append(data, []byte("data\x04\x00\x00\x00\x7f\x82\x80\x7f")...)
}
func testMediaZip(t *testing.T, files map[string][]byte) []byte {
	t.Helper()
	var b bytes.Buffer
	z := zip.NewWriter(&b)
	for name, data := range files {
		if err := addFile(z, name, data); err != nil {
			t.Fatal(err)
		}
	}
	if err := z.Close(); err != nil {
		t.Fatal(err)
	}
	return b.Bytes()
}
func TestListening(t *testing.T) {
	s, err := openStore(":memory:")
	if err != nil {
		t.Fatal(err)
	}
	defer closeTest(t, s)
	wav := tinyWave()
	src := []byte(`{"id":"audio-test","title":"test","source":"test","license":"test","questions":[{"id":"q","section":"听力","unit":"A","audio":"audio/test.wav","transcript":"Hi","points":1.5,"stem":"What?","options":["a","b"],"answer":"A","rating":1400,"explanation":"yes"}]}`)
	if _, _, err := decode(src); err == nil {
		t.Fatal("plain JSON with audio accepted")
	}
	files := map[string][]byte{"bank.json": src, "LICENSE": []byte("test"), "audio/test.wav": wav}
	bank, err := s.install(testMediaZip(t, files))
	if err != nil {
		t.Fatal(err)
	}
	r := httptest.NewRequest("GET", "http://localhost/audio/audio-test/test.wav", nil)
	r.Header.Set("Range", "bytes=16-23")
	w := httptest.NewRecorder()
	s.router("localhost").ServeHTTP(w, r)
	if w.Code != 206 || w.Header().Get("Content-Type") != "audio/wav" || !bytes.Equal(w.Body.Bytes(), wav[16:24]) {
		t.Fatal(w.Code, w.Header())
	}
	raw, err := s.export(bank.ID, "bank")
	if err != nil {
		t.Fatal(err)
	}
	got, assets, err := decode(raw)
	if err != nil || !bytes.Equal(assets["audio/test.wav"], wav) || got.Questions[0].Transcript != "Hi" || got.Questions[0].Points != 1.5 {
		t.Fatal(err)
	}
	for _, bad := range []string{"../test.wav", "audio/../test.wav", "https://a/test.wav", "audio/b.exe", "audio/test.wav?a", "audio/test%2fwav"} {
		files["bank.json"] = bytes.ReplaceAll(src, []byte("audio/test.wav"), []byte(bad))
		if _, _, err = decode(testMediaZip(t, files)); err == nil {
			t.Fatal("accepted invalid audio", bad)
		}
	}
	files["bank.json"] = src
	files["audio/test.wav"] = []byte("unrelated text")
	if _, _, err = decode(testMediaZip(t, files)); err == nil {
		t.Fatal("wrong type")
	}
	delete(files, "audio/test.wav")
	if _, _, err = decode(testMediaZip(t, files)); err == nil {
		t.Fatal("missing audio")
	}
}
func TestESQListening(t *testing.T) {
	wav := tinyWave()
	files := map[string][]byte{
		"manifest.json":         []byte(`{"format":"esq","schemaVersion":"1.1","packageId":"a.b","papers":[{"paperKey":"p","path":"papers/test.json","answerPath":"answers/test.json"}]}`),
		"papers/test.json":      []byte(`{"paperKey":"p","year":2026,"units":[{"unitKey":"u","type":"listening","passage":{"blocks":[{"type":"paragraph","text":"Private transcript"},{"type":"audio","assetId":"track"}]},"questions":[{"questionKey":"k","number":1,"stem":"Which?","options":[{"key":"X","content":"One"},{"key":"Y","content":"Two"}]}]}]}`),
		"answers/test.json":     []byte(`{"paperKey":"p","answers":{"k":{"correctOption":"Y","score":2}}}`),
		"assets/audio/test.wav": wav,
		"assets/index.json":     []byte(fmt.Sprintf(`{"assets":[{"assetId":"track","path":"assets/audio/test.wav","size":%d,"mediaType":"audio/wav","sha256":"%x"}]}`, len(wav), sha256.Sum256(wav))),
	}
	b, a, err := decode(testMediaZip(t, files))
	if err != nil {
		t.Fatal(err)
	}
	q := b.Questions[0]
	if q.Answer != "B" || q.Transcript != "Private transcript" || q.Material != "" || len(q.Audio) != 1 || !bytes.Equal(a[q.Audio[0]], wav) {
		t.Fatal(q)
	}
	files["assets/audio/test.wav"] = append(wav, 0)
	if _, _, err := decode(testMediaZip(t, files)); err == nil {
		t.Fatal("invalid digest accepted")
	}
}
func TestMultipleTracks(t *testing.T) {
	var tracks Tracks
	if err := json.Unmarshal([]byte(`["audio/a.mp3","audio/b.wav"]`), &tracks); err != nil || len(tracks) != 2 {
		t.Fatal(err)
	}
}
