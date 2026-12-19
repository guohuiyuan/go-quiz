//go:build !bundled

package main

import (
	"io/fs"
	"testing"
)

func TestReleaseStartsEmpty(t *testing.T) {
	if _, err := fs.Stat(bundle, "banks"); err == nil {
		t.Fatal("release embeds banks")
	}
	s, err := openStore(":memory:")
	if err != nil {
		t.Fatal(err)
	}
	t.Cleanup(func() {
		if err := s.Close(); err != nil {
			t.Error(err)
		}
	})
	if err = s.seed(); err != nil {
		t.Fatal(err)
	}
	var n int
	if err = s.QueryRow("SELECT COUNT(*) FROM banks").Scan(&n); err != nil || n != 0 {
		t.Fatalf("banks=%d err=%v", n, err)
	}
}
