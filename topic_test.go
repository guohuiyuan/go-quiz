package main

import (
	"encoding/json"
	"testing"
)

func TestKnowledgeTopic(t *testing.T) {
	var b Bank
	if err := json.Unmarshal(testData("tagged", 2), &b); err != nil {
		t.Fatal(err)
	}
	if err := b.validate(); err != nil {
		t.Fatal(err)
	}
	q := &b.Questions[0]
	q.Topic = "数轴"
	q.TopicID = "cnm_004"
	if b.validate() == nil {
		t.Fatal("incomplete classification accepted")
	}
	for _, kind := range []string{"conceptual", "procedural", "application", "reasoning", "modeling"} {
		q.TopicType = kind
		raw, _ := json.Marshal(b)
		got, _, err := decode(raw)
		if err != nil || got.Questions[0].TopicID != q.TopicID || got.Questions[0].TopicType != kind {
			t.Fatal(err, "failed round trip")
		}
	}
	q.TopicType = "判断"
	if b.validate() == nil {
		t.Fatal("answer kind used as concept type")
	}
	q.TopicType = "conceptual"
	b.Questions[1].TopicID = q.TopicID
	b.Questions[1].TopicType = q.TopicType
	b.Questions[1].Topic = "倒数"
	if b.validate() == nil {
		t.Fatal("inconsistent names accepted")
	}
}
