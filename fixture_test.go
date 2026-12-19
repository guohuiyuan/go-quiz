package main

import (
	"archive/zip"
	"bytes"
	"encoding/json"
	"fmt"
	"io"
	"strings"
	"testing"
)

func closeTest(t *testing.T, c io.Closer) {
	t.Helper()
	if err := c.Close(); err != nil {
		t.Error(err)
	}
}

func testData(id string, n int) []byte {
	b := Bank{ID: id, Title: "测试数据" + id, Source: "test", License: "test"}
	for i := 1; i <= n; i++ {
		b.Questions = append(b.Questions, Question{ID: fmt.Sprintf("q%d", i), Section: "测试", Stem: fmt.Sprintf("模拟题 %d", i), Options: []string{"甲", "乙", "丙", "丁"}, Answer: "C", Rating: 1300, Explanation: "测试"})
	}
	raw, _ := json.Marshal(b)
	return raw
}
func seedTest(t *testing.T, s store) {
	t.Helper()
	for id, n := range map[string]int{"fixture": 12, "other": 3} {
		if _, err := s.install(testData(id, n)); err != nil {
			t.Fatal(err)
		}
	}
}
func TestPlans(t *testing.T) {
	s, err := openStore(":memory:")
	if err != nil {
		t.Fatal(err)
	}
	defer closeTest(t, s)
	seedTest(t, s)
	for _, bad := range []string{"{}", `{"bad":["fixture"]}`, `{"douyin":["../bad"]}`} {
		if _, err := readJobs(strings.NewReader(bad)); err == nil {
			t.Fatal(bad)
		}
	}
	jobs, err := readJobs(strings.NewReader(`{"bilibili":["fixture","fixture"],"xiaohongshu":["other"]}`))
	if err != nil || len(jobs) != 2 {
		t.Fatal(err, jobs)
	}
	var names []string
	err = s.buildJobs(jobs, func(name string, d []byte) error {
		names = append(names, name)
		_, e := zip.NewReader(bytes.NewReader(d), int64(len(d)))
		return e
	})
	if err != nil || strings.Join(names, ",") != "fixture/bilibili.zip,other/xiaohongshu.zip" {
		t.Fatal(err, names)
	}
}
