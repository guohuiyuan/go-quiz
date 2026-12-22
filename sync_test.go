package main

import (
	"context"
	"strings"
	"testing"
	"time"
)

func TestPairLearningRecords(t *testing.T) {
	original := studyDelta{
		"q:one":  {100, []byte(`{"wrong":true}`)},
		"q:two":  {200, []byte(`{"fav":true}`)},
		"w:lost": {300, []byte("null")},
	}
	offer, err := newOffer("127.0.0.1", exchange{"same", original})
	if err != nil {
		t.Fatal(err)
	}
	defer closeAndLog(offer.http)
	ctx, cancel := context.WithTimeout(context.Background(), 5*time.Second)
	defer cancel()
	if _, err = joinOffer(ctx, offer.code, exchange{"other", nil}); err == nil {
		t.Fatal("different bank accepted")
	}
	addr, _, _ := strings.Cut(offer.code, "#")
	if _, err = joinOffer(ctx, addr+"#AAAAAAAAAAAAAAAAAAAAAA", exchange{"same", nil}); err == nil {
		t.Fatal("wrong code accepted")
	}
	fromHost, err := joinOffer(ctx, offer.code, exchange{"same", studyDelta{
		"q:one":  {400, []byte(`{"wrong":false}`)},
		"q:two":  {200, []byte(`{"fav":true}`)},
		"w:lost": {110, []byte(`{"text":"lost"}`)},
	}})
	if err != nil || len(fromHost) != 1 || string(fromHost["w:lost"].Data) != "null" {
		t.Fatal(err, fromHost)
	}
	select {
	case fromClient := <-offer.done:
		if len(fromClient) != 1 || fromClient["q:one"].Time != 400 {
			t.Fatal(fromClient)
		}
	case <-ctx.Done():
		t.Fatal(ctx.Err())
	}
	if _, err = joinOffer(ctx, offer.code, exchange{"same", nil}); err == nil {
		t.Fatal("code reused")
	}
}
