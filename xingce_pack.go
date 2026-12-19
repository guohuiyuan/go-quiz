package main

import (
	"archive/zip"
	"bytes"
	"encoding/json"
	"errors"
	"fmt"
	"image"
	"io/fs"
	"reflect"
	"regexp"
	"sort"
	"strings"
)

var xingcePicture = regexp.MustCompile(`^(题目图|公式图)/[A-Za-z0-9_-][A-Za-z0-9_.-]*\.(png|jpg|jpeg)$`)

// Visit only the images referenced by the bank, never unrelated files or user data.
func pictureNames(b Bank) ([]string, error) {
	seen := make(map[string]bool)
	var names []string
	for _, q := range b.Questions {
		fields := []string{q.Material, q.Stem, q.Explanation}
		for _, text := range append(fields, q.Options...) {
			for _, token := range imageToken.FindAllString(text, -1) {
				name := token[5 : len(token)-1]
				if !xingcePicture.MatchString(name) {
					return nil, fmt.Errorf("无效图片引用 %q", name)
				}
				if !seen[name] {
					names = append(names, name)
					seen[name] = true
				}
			}
		}
	}
	sort.Strings(names)
	return names, nil
}

func readConverted(dir fs.FS) (Bank, Assets, error) {
	var b Bank
	raw, err := fs.ReadFile(dir, "bank.json")
	if err != nil {
		return b, nil, err
	}
	if err = json.Unmarshal(raw, &b); err != nil {
		return b, nil, err
	}
	license, err := fs.ReadFile(dir, "LICENSE")
	if err != nil || b.ID != personal || b.Source != xingceSource || !strings.Contains(b.License, "ERRRC") || b.License != string(license) {
		return b, nil, errors.New("行测题库的来源或许可不完整")
	}
	if err = b.validate(); err != nil {
		return b, nil, err
	}
	names, err := pictureNames(b)
	if err != nil {
		return b, nil, err
	}
	assets := Assets{}
	for _, name := range names {
		data, err := fs.ReadFile(dir, "img/"+name)
		if err != nil {
			return b, nil, err
		}
		if _, _, err = image.DecodeConfig(bytes.NewReader(data)); err != nil {
			return b, nil, fmt.Errorf("%s: %w", name, err)
		}
		assets[name] = data
	}
	return b, assets, nil
}

func addFile(z *zip.Writer, name string, data []byte) error {
	dst, err := z.Create(name)
	if err != nil {
		return err
	}
	_, err = dst.Write(data)
	return err
}

type pictureInfo struct {
	Path   string `json:"path"`
	Width  int    `json:"width"`
	Height int    `json:"height"`
}

// Store each distinct question body once. Keep paper variants and their order.
type appBank struct {
	Bank
	Pictures map[string]pictureInfo `json:"pictures,omitempty"`
	Papers   []string               `json:"papers,omitempty"`
	Entries  [][2]int               `json:"entries,omitempty"`
}

func (p *appBank) compact() {
	questions := p.Questions
	p.Questions = nil
	byID := make(map[string][]int)
	papers := make(map[string]int)
	for _, q := range questions {
		paper, ok := papers[q.Paper]
		if !ok {
			paper = len(p.Papers)
			papers[q.Paper] = paper
			p.Papers = append(p.Papers, q.Paper)
		}
		q.Paper = ""
		n := len(p.Questions)
		for _, idx := range byID[q.ID] {
			if reflect.DeepEqual(q, p.Questions[idx]) {
				n = idx
				break
			}
		}
		if n == len(p.Questions) {
			p.Questions = append(p.Questions, q)
			byID[q.ID] = append(byID[q.ID], n)
		}
		p.Entries = append(p.Entries, [2]int{n, paper})
	}
}

func (s store) writeXingce(z *zip.Writer, p *appBank, archive bool) error {
	names, err := pictureNames(p.Bank)
	if err != nil {
		return err
	}
	p.Pictures = map[string]pictureInfo{}
	for i, name := range names {
		var data []byte
		if err = s.QueryRow("SELECT body FROM assets WHERE name=?", name).Scan(&data); err != nil {
			return fmt.Errorf("配图 %s: %w", name, err)
		}
		filename := "img/" + name
		if !archive {
			cfg, format, err := image.DecodeConfig(bytes.NewReader(data))
			if err != nil {
				return err
			}
			if format == "jpeg" {
				format = "jpg"
			}
			filename = fmt.Sprintf("img/%04d.%s", i, format)
			p.Pictures[name] = pictureInfo{filename, cfg.Width, cfg.Height}
		}
		if err = addFile(z, filename, data); err != nil {
			return err
		}
	}
	if archive {
		raw, err := json.Marshal(p.Bank)
		if err != nil {
			return err
		}
		if err = addFile(z, "bank.json", raw); err != nil {
			return err
		}
		return addFile(z, "LICENSE", []byte(p.License))
	}
	p.compact()
	return nil
}
