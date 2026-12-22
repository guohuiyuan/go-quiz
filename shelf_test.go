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
