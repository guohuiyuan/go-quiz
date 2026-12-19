package main

import (
	"encoding/json"
	"path/filepath"
	"strings"
	"testing"
)

func TestRatingMigration(t *testing.T) {
	path := filepath.Join(t.TempDir(), "legacy.db")
	s, err := openStore(path)
	if err != nil {
		t.Fatal(err)
	}
	old := `{"id":"test","title":"旧版","license":"AGPL","source":"sample","questions":[{"id":"one","section":"a","level":3,"stem":"题","options":["是","否"],"answer":"A"}]}`
	state := `{"run":{"pos":0},"levels":{"one":6},"data":{"one":{"fav":true,"note":"记得复习"}}}`
	if _, err = s.Exec("INSERT INTO banks VALUES('test','旧版',1,?,?)", old, state); err != nil {
		t.Fatal(err)
	}
	if _, err = s.Exec("PRAGMA user_version=0"); err != nil {
		t.Fatal(err)
	}
	closeTest(t, s)
	for range 2 {
		s, err = openStore(path)
		if err != nil {
			t.Fatal(err)
		}
		var body, actual string
		err = s.QueryRow("SELECT body,state FROM banks WHERE id='test'").Scan(&body, &actual)
		if err != nil {
			t.Fatal(err)
		}
		if !strings.Contains(body, `"rating":1300`) || strings.Contains(body, `"level":`) || !strings.Contains(actual, `"one":1800`) || !strings.Contains(actual, `"fav":true`) || !strings.Contains(actual, "记得复习") || !strings.Contains(actual, `"pos":0`) {
			t.Fatal(body, actual)
		}
		closeTest(t, s)
	}
}
func TestRatingLimits(t *testing.T) {
	for _, rating := range []int{799, 800, 1700, 1701, 4000, 4001} {
		b := Bank{ID: "test", Title: "test", Source: "test", License: "test", Questions: []Question{{ID: "q", Stem: "a", Section: "b", Rating: rating, Answer: "A", Options: []string{"1", "2"}}}}
		data, _ := json.Marshal(b)
		_, _, err := decode(data)
		if (err == nil) != (rating >= 800 && rating <= 4000) {
			t.Fatal(rating, err)
		}
	}
}
