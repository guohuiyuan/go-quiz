//go:build bundled

package main

import (
	"fmt"
	"testing"
	"testing/fstest"
)

func TestOptionalBanks(t *testing.T) {
	s, err := openStore(":memory:")
	if err != nil {
		t.Fatal(err)
	}
	t.Cleanup(func() {
		if err := s.Close(); err != nil {
			t.Error(err)
		}
	})
	files := fstest.MapFS{"banks/README.md": {}}
	if s.seedFrom(files) == nil {
		t.Fatal("empty bundled build")
	}
	for _, id := range []string{"algebra", "physics"} {
		files["banks/"+id+".json"] = &fstest.MapFile{Data: []byte(fmt.Sprintf(`{"id":"%s","title":"exam","source":"teacher","license":"private","questions":[{"id":"a","section":"one","stem":"1+1","options":["2","3"],"answer":"A","rating":900}]}`, id))}
	}
	if err = s.seedFrom(files); err != nil {
		t.Fatal(err)
	}
	if _, err = s.Exec(`UPDATE banks SET title='edited',state='{"progress":1}' WHERE id='algebra'`); err != nil {
		t.Fatal(err)
	}
	if err = s.seedFrom(files); err != nil {
		t.Fatal(err)
	}
	var ok bool
	if err = s.QueryRow(`SELECT (SELECT COUNT(*) FROM banks)=2 AND (SELECT v FROM preference WHERE k='current')='algebra' AND EXISTS(SELECT 1 FROM banks WHERE title='edited' AND state='{"progress":1}')`).Scan(&ok); err != nil || !ok {
		t.Fatalf("lost content or selection: %v", err)
	}
	files["banks/wrong.json"] = files["banks/physics.json"]
	if s.seedFrom(files) == nil {
		t.Fatal("mismatched ID")
	}
}
