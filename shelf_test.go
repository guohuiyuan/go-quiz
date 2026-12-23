package main

import "testing"

func TestShelfProgress(t *testing.T) {
	var card shelfCard
	body := []byte(`{"questions":[{"id":"a","section":"数学","ocrSource":"甲.pdf","rating":900},{"id":"a","section":"数论","ocrSource":"乙.pdf","rating":900},{"id":"b","section":"数学","rating":1600}]}`)
	state := []byte(`{"data":{"a":{"n":3},"b":{"n":0},"old":{"n":6}},"levels":{"a":2000}}`)
	if err := card.summarize(body, state); err != nil {
		t.Fatal(err)
	}
	if card.Practiced != 1 || card.Unique != 2 || len(card.Sources) != 2 || card.Sources[1] != "乙.pdf" || len(card.Sections) != 2 || card.Low != 1600 || card.High != 2000 {
		t.Fatalf("unexpected summary %+v", card)
	}
}

func TestShelfCatalog(t *testing.T) {
	const questions = `"questions":[
		{"id":"a","paper":"甲","section":"集合","rating":1700},
		{"id":"a","paper":"乙","section":"集合","rating":1700},
		{"id":"b","paper":"乙","section":"图论","rating":1701},
		{"id":"c","paper":"乙","section":"图论","rating":2000},
		{"id":"d","section":"图论","rating":1400}]`
	const state = `{"data":{"a":{"n":2}},"levels":{"d":2001}}`
	for _, tc := range []struct {
		index  string
		papers int
	}{
		{"", 2},
		{`"paperIndex":[{"paper":"卷一","ocrSource":"上册"},{"paper":"卷一","ocrSource":"下册"}],`, 1},
	} {
		var card shelfCard
		body := `{"source":"原题","license":"学习使用",` + tc.index + questions + "}"
		if err := card.summarize([]byte(body), []byte(state)); err != nil {
			t.Fatal(err)
		}
		if card.Source != "原题" || card.License != "学习使用" || card.Papers != tc.papers ||
			card.Unique != 4 || card.Practiced != 1 || card.Low != 1700 || card.High != 2001 ||
			card.Bins != [3]int{1, 2, 1} {
			t.Fatalf("unexpected shelf card: %+v", card)
		}
	}
}
