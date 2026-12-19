//go:build bundled

package main

import (
	"encoding/json"
	"testing"
)

func TestOnlyRatingsCanChange(t *testing.T) {
	raw := testData("rated", 3)
	var next Bank
	if err := json.Unmarshal(raw, &next); err != nil {
		t.Fatal(err)
	}
	next.Questions[1].Rating = 2870
	got, err := withBundledRatings(raw, next)
	if err != nil || got == nil {
		t.Fatal("rating sync failed", err)
	}
	var b Bank
	if err = json.Unmarshal(got, &b); err != nil || b.Questions[1].Rating != 2870 {
		t.Fatal("score lost", err)
	}
	for _, change := range []func(*Bank){
		func(b *Bank) { b.Questions[0], b.Questions[1] = b.Questions[1], b.Questions[0] },
		func(b *Bank) { b.Questions[0].Answer = "A" },
		func(b *Bank) { b.License = "different" },
		func(b *Bank) { b.Questions = b.Questions[1:] },
	} {
		if err = json.Unmarshal(raw, &b); err != nil {
			t.Fatal(err)
		}
		change(&b)
		if out, err := withBundledRatings(raw, b); err != nil || out != nil {
			t.Fatal("changed bank must not replace existing content", err)
		}
	}
}
