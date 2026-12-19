package main

import (
	"archive/zip"
	"bytes"
	"encoding/json"
	"errors"
	"io/fs"
	"strings"
)

func (s store) export(id, target string) ([]byte, error) {
	if id == personal {
		return nil, errors.New("上游行测真题仅供个人学习，禁止二次分发")
	}
	if target != "bilibili" && target != "douyin" {
		return nil, errors.New("未知平台")
	}
	var raw, state []byte
	if err := s.QueryRow("SELECT body,state FROM banks WHERE id=?", id).Scan(&raw, &state); err != nil {
		return nil, err
	}
	var b Bank
	if err := json.Unmarshal(raw, &b); err != nil {
		return nil, err
	}
	var ratings struct{ Levels map[string]int }
	if err := json.Unmarshal(state, &ratings); err != nil {
		return nil, err
	}
	for i, q := range b.Questions {
		if l := ratings.Levels[q.ID]; validRating(l) {
			b.Questions[i].Rating = l
		}
	}
	data, err := json.Marshal(b)
	if err != nil {
		return nil, err
	}
	var buf bytes.Buffer
	z := zip.NewWriter(&buf)
	dir := "web/"
	if target == "douyin" {
		dir = "canvas/"
	}
	files, _ := fs.Glob(bundle, dir+"*")
	if target == "bilibili" {
		files = append(files, "LICENSE")
	} else {
		files = append(files, "web/spring.png")
	}
	for _, f := range files {
		src, err := bundle.ReadFile(f)
		if err != nil {
			return nil, err
		}
		name := strings.TrimPrefix(strings.TrimPrefix(f, dir), "web/")
		if name == "bank.js" || name == "main.js" {
			src = append(append([]byte("const packaged="), data...), append([]byte(";\n"), src...)...)
		}
		w, err := z.Create(name)
		if err != nil {
			return nil, err
		}
		if _, err = w.Write(src); err != nil {
			return nil, err
		}
	}
	if err := z.Close(); err != nil {
		return nil, err
	}
	if buf.Len() >= 50000000 {
		return nil, errors.New("导出超过 50 MB，请拆分题库")
	}
	return buf.Bytes(), nil
}
