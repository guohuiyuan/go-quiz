package main

import (
	"archive/zip"
	"bytes"
	"context"
	"crypto/sha256"
	"encoding/json"
	"fmt"
	"io"
	"net/http"
	"os"
	"path/filepath"
	"strings"
	"testing"
)

type transportFunc func(*http.Request) (*http.Response, error)

func (f transportFunc) RoundTrip(r *http.Request) (*http.Response, error) { return f(r) }
func testReply(s string) *http.Response {
	return &http.Response{StatusCode: 200, Header: make(http.Header), Body: io.NopCloser(strings.NewReader(s))}
}

func TestUpdateInstall(t *testing.T) {
	dir := t.TempDir()
	target := updateTarget{asset: "go-quiz-desktop-windows-amd64.zip", exe: filepath.Join(dir, "quiz.exe")}
	if err := os.WriteFile(target.exe, []byte("old"), 0755); err != nil {
		t.Fatal(err)
	}
	u := newUpdater(target)
	ctx := context.Background()
	check := func(path, s string) {
		t.Helper()
		b, err := os.ReadFile(path)
		if err != nil || string(b) != s {
			t.Fatal(path, err)
		}
	}
	const tag = "v100.0.0"
	var data bytes.Buffer
	rel := releaseInfo{Tag: tag}
	bundle := func(name string) {
		data.Reset()
		z := zip.NewWriter(&data)
		f, err := z.Create(name)
		if err != nil {
			t.Fatal(err)
		}
		if _, err = io.WriteString(f, "new"); err != nil {
			t.Fatal(err)
		}
		if err = z.Close(); err != nil {
			t.Fatal(err)
		}
		rel.Assets = []releaseFile{{Name: target.asset, Size: int64(data.Len()), URL: releaseBase + tag + "/" + target.asset, Digest: fmt.Sprintf("sha256:%x", sha256.Sum256(data.Bytes()))}}
	}
	u.client.Transport = transportFunc(func(r *http.Request) (*http.Response, error) {
		switch r.URL.String() {
		case releaseAPI:
			b, err := json.Marshal(rel)
			return testReply(string(b)), err
		case releaseBase + tag + "/" + target.asset:
			return testReply(data.String()), nil
		default:
			t.Fatal("unexpected request")
			return nil, nil
		}
	})
	reject := func() {
		t.Helper()
		if u.install(ctx, tag) == nil {
			t.Fatal("bad update accepted")
		}
		check(target.exe, "old")
	}
	bundle("../go-quiz.exe")
	reject()
	bundle("go-quiz.exe")
	rel.Assets[0].Digest = "sha256:" + strings.Repeat("0", 64)
	reject()
	bundle("go-quiz.exe")
	rel.Assets[0].URL = "https://example.org/package"
	reject()
	bundle("go-quiz.exe")
	rel.Prerelease = true
	reject()
	rel.Prerelease = false
	rel.Tag = "v" + AppVersion
	if r, err := u.latest(ctx); err != nil || r.Available {
		t.Fatal("same version offered", err)
	}
	rel.Tag = tag
	if u.install(ctx, "v99.9.9") == nil {
		t.Fatal("changed release accepted")
	}
	if replaceProgram(target.exe, filepath.Join(dir, "missing")) == nil {
		t.Fatal("missing accepted")
	}
	check(target.exe, "old")
	if err := u.install(ctx, tag); err != nil {
		t.Fatal(err)
	}
	check(target.exe, "new")
	check(target.exe+".go-quiz-previous", "old")
	if u.install(ctx, tag) == nil {
		t.Fatal("installed twice")
	}
}
