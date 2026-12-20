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
	return s.buildPackage(id, target, false)
}
func (s store) buildPackage(id, target string, licensed bool) ([]byte, error) {
	if id == personal && !licensed {
		return nil, errors.New("行测真题需要另行取得分发许可，仅限已获授权的发布者在命令行打包")
	}
	archive := target == "bank"
	if !archive && target != "bilibili" && target != "douyin" {
		return nil, errors.New("未知平台")
	}
	b, err := s.exportBank(id)
	if err != nil {
		return nil, err
	}
	var buf bytes.Buffer
	z := zip.NewWriter(&buf)
	p := appBank{Bank: b}
	if archive && id != personal {
		if names, e := pictureNames(b); e != nil || len(names) == 0 {
			return nil, errors.New("纯文字题库请用 JSON")
		}
	}
	if err := s.writePictures(z, &p, target); err != nil {
		return nil, err
	}
	if archive {
		if err := z.Close(); err != nil {
			return nil, err
		}
		return buf.Bytes(), nil
	}
	data, err := json.Marshal(p)
	if err != nil {
		return nil, err
	}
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
		if name == "import.js" {
			continue
		}
		if name == "index.html" {
			src = bytes.ReplaceAll(src, []byte(`<script defer src="import.js"></script>`), nil)
		}
		if name == "bank.js" || name == "main.js" {
			prefix := append([]byte("const packaged="), data...)
			prefix = append(prefix, ";\n"...)
			if len(p.Entries) > 0 {
				prefix = append(prefix, `packaged.questions=packaged.entries.map(([q,p])=>({...packaged.questions[q],paper:packaged.papers[p]}));
delete packaged.entries;
delete packaged.papers;
`...)
			}
			if name == "main.js" {
				response, err := bundle.ReadFile("web/response.js")
				if err != nil {
					return nil, err
				}
				prefix = append(prefix, response...)
			}
			src = append(prefix, src...)
		}
		if err = addFile(z, name, src); err != nil {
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

func (s store) exportBank(id string) (Bank, error) {
	var raw, state []byte
	if err := s.QueryRow("SELECT body,state FROM banks WHERE id=?", id).Scan(&raw, &state); err != nil {
		return Bank{}, err
	}
	var b Bank
	if err := json.Unmarshal(raw, &b); err != nil {
		return Bank{}, err
	}
	var ratings struct{ Levels map[string]int }
	if err := json.Unmarshal(state, &ratings); err != nil {
		return Bank{}, err
	}
	for i, q := range b.Questions {
		if l := ratings.Levels[q.ID]; validRating(l) {
			b.Questions[i].Rating = l
		}
	}
	return b, nil
}
