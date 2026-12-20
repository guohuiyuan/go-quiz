package main

import (
	"encoding/json"
	"testing"
)

func TestWrittenAndTagValidation(t *testing.T) {
	var b Bank
	if err := json.Unmarshal(testData("formats", 1), &b); err != nil {
		t.Fatal(err)
	}
	q := &b.Questions[0]
	q.Tags = []KnowledgeTag{{"t1", "数轴", "conceptual"}, {"t2", "计算", "procedural"}}
	q.Options = nil
	q.Answer = "参考答案"
	for _, kind := range []string{"short", "solution", "calculation", "proof", "essay", "analysis", "translation", "drawing", "open", "fill"} {
		q.Type = kind
		data, _ := json.Marshal(b)
		got, _, err := decode(data)
		if err != nil || len(got.Questions[0].Tags) != 2 || got.Questions[0].Type != kind {
			t.Fatal(kind, err)
		}
	}
	q.Blanks = [][]string{{"1", "一"}, {"2"}}
	if err := b.validate(); err != nil {
		t.Fatal(err)
	}
	for _, change := range []func(*Question){
		func(q *Question) { q.Type = "proof" },
		func(q *Question) { q.Blanks = [][]string{{" "}} },
		func(q *Question) { q.Tags = append(q.Tags, q.Tags[0]) },
		func(q *Question) { q.Topic = "旧标签" },
		func(q *Question) { q.Options = []string{"A", "B"} },
		func(q *Question) { q.Type = "unknown"; q.Blanks = nil },
		func(q *Question) { q.Answer = " " },
	} {
		original := *q
		change(q)
		if b.validate() == nil {
			t.Errorf("accepted invalid question %+v", q)
		}
		*q = original
	}
}
