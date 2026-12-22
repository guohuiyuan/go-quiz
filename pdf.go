package main

import (
	"archive/zip"
	"bytes"
	"encoding/json"
	"errors"
	"fmt"
	"net/http"
	"os"
	"path/filepath"
	"strings"
)

type pdfRequest struct {
	IDs     []int
	Layout  string
	Part    string
	Explain bool
	Save    bool
}

func (s store) booklet(id string, req pdfRequest) ([]byte, error) {
	style, ok := styles[req.Layout]
	if !ok || len(req.IDs) == 0 || (req.Part != "combined" && req.Part != "answers" && req.Part != "both") {
		return nil, errors.New("请检查题目与导出格式")
	}
	var raw, state []byte
	if err := s.QueryRow("SELECT body,state FROM banks WHERE id=?", id).Scan(&raw, &state); err != nil {
		return nil, err
	}
	var b Bank
	if err := json.Unmarshal(raw, &b); err != nil {
		return nil, err
	}
	var edits struct{ Levels map[string]int }
	if err := json.Unmarshal(state, &edits); err != nil {
		return nil, err
	}
	questions, err := b.paperQuestions()
	if err != nil {
		return nil, err
	}
	var qs []Question
	seen := map[int]bool{}
	for _, i := range req.IDs {
		if i < 0 || i >= len(questions) || seen[i] {
			return nil, errors.New("试题序号无效，请重新组卷")
		}
		q := questions[i]
		if v := edits.Levels[q.ID]; validRating(v) {
			q.Rating = v
		}
		qs = append(qs, q)
		seen[i] = true
	}
	book := workbook{sheetStyle: style, title: b.Title, origin: fmt.Sprintf("练习资料  ·  共 %d 题", len(qs)), personal: id == personal}
	book.lookup = func(name string) ([]byte, error) {
		var data []byte
		err := s.QueryRow("SELECT body FROM assets WHERE name=?", assetKey(id, name)).Scan(&data)
		return data, err
	}
	if err := book.plan(qs, req.Explain); err != nil {
		return nil, err
	}
	switch req.Part {
	case "combined":
		return book.render(&book.questions, &book.answers)
	case "answers":
		return book.render(&book.answers)
	}
	var buf bytes.Buffer
	archive := zip.NewWriter(&buf)
	for _, v := range []*volume{&book.questions, &book.answers} {
		data, err := book.render(v)
		if err != nil {
			return nil, err
		}
		title := strings.Map(func(r rune) rune {
			if strings.ContainsRune("/\\:*?\"<>|", r) || r < 32 {
				return '_'
			}
			return r
		}, short(b.Title, 36))
		w, err := archive.Create(fmt.Sprintf("【%s】%s · %s.pdf", style.name, title, v.label))
		if err != nil {
			return nil, err
		}
		if _, err = w.Write(data); err != nil {
			return nil, err
		}
	}
	if book.personal {
		w, err := archive.Create("使用条款.txt")
		if err != nil {
			return nil, err
		}
		if _, err = w.Write([]byte(b.Source + "\n\n" + b.License)); err != nil {
			return nil, err
		}
	}
	if err := archive.Close(); err != nil {
		return nil, err
	}
	return buf.Bytes(), nil
}

// Desktop WebViews do not consistently support blob downloads. Save in a dedicated directory.
func saveBooklet(name string, data []byte) (string, error) {
	home, err := os.UserHomeDir()
	if err != nil {
		return "", err
	}
	dir := filepath.Join(home, "Downloads", "知晴")
	if err = os.MkdirAll(dir, 0700); err != nil {
		return "", err
	}
	file, err := os.CreateTemp(dir, name)
	if err != nil {
		return "", err
	}
	_, err = file.Write(data)
	if closeErr := file.Close(); err == nil {
		err = closeErr
	}
	if err != nil {
		return "", errors.Join(err, os.Remove(file.Name()))
	}
	return file.Name(), nil
}
func (s store) pdfHandler(w http.ResponseWriter, r *http.Request) {
	var req pdfRequest
	if err := json.NewDecoder(http.MaxBytesReader(w, r.Body, 2<<20)).Decode(&req); err != nil {
		http.Error(w, "无效的导出请求", 400)
		return
	}
	if req.Part == "" {
		req.Part = "combined"
	}
	id := r.PathValue("id")
	if !slug.MatchString(id) {
		http.NotFound(w, r)
		return
	}
	data, err := s.booklet(id, req)
	if err != nil {
		http.Error(w, err.Error(), 400)
		return
	}
	typ, ext := "application/pdf", ".pdf"
	if req.Part == "both" {
		typ, ext = "application/zip", ".zip"
	}
	if req.Save {
		name := fmt.Sprintf("【%s】%s-%s-*%s", styles[req.Layout].name, id, map[string]string{"answers": "答案含原题", "combined": "题目与答案", "both": "双册"}[req.Part], ext)
		path, err := saveBooklet(name, data)
		if err != nil {
			http.Error(w, err.Error(), 500)
			return
		}
		w.Header().Set("Content-Type", "text/plain; charset=utf-8")
		writeBytes(w, []byte(path))
		return
	}
	w.Header().Set("Content-Type", typ)
	w.Header().Set("Content-Disposition", "attachment; filename="+id+"-"+req.Layout+"-"+req.Part+ext)
	writeBytes(w, data)
}
