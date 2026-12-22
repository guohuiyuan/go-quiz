package main

import (
	"archive/zip"
	"bytes"
	"encoding/base64"
	"encoding/json"
	"errors"
	"fmt"
	"image"
	"io/fs"
	"path"
	"reflect"
	"regexp"
	"sort"
	"strings"
)

var xingcePicture = regexp.MustCompile(`^(题目图|公式图)/[A-Za-z0-9_-][A-Za-z0-9_.-]*\.(png|jpg|jpeg)$`)

var customPicture = regexp.MustCompile(`^images/[A-Za-z0-9_-][A-Za-z0-9_.-]*\.(png|jpg|jpeg)$`)

// Keep upstream keys unchanged so existing installations need no migration.
func assetKey(id, name string) string {
	if id == personal {
		return name
	}
	return id + "/" + name
}

func archiveName(id, name string) string {
	if id == personal {
		return "img/" + name
	}
	return name
}

// Visit only the media referenced by the bank, never unrelated files or user data.
func mediaNames(b Bank) ([]string, error) {
	seen := make(map[string]bool)
	var names []string
	questions, err := b.paperQuestions()
	if err != nil {
		return nil, err
	}
	for _, q := range questions {
		for _, track := range q.Audio {
			if !seen[track] {
				names = append(names, track)
				seen[track] = true
			}
		}
		fields := []string{q.Material, q.Stem, q.Explanation}
		for _, text := range append(fields, q.Options...) {
			tokens := imageToken.FindAllString(text, -1)
			if len(tokens) != strings.Count(text, "[img:") {
				return nil, fmt.Errorf("题 %s 图片标记不完整", q.ID)
			}
			for _, token := range tokens {
				name := token[5 : len(token)-1]
				if (b.ID == personal && !xingcePicture.MatchString(name)) || (b.ID != personal && !customPicture.MatchString(name)) {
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

func readConverted(dir *zip.Reader) (Bank, Assets, error) {
	var b Bank
	raw, err := fs.ReadFile(dir, "bank.json")
	if err != nil {
		return b, nil, err
	}
	if err = json.Unmarshal(raw, &b); err != nil {
		return b, nil, err
	}
	license, err := fs.ReadFile(dir, "LICENSE")
	if err != nil || b.License != string(license) {
		return b, nil, errors.New("题库 LICENSE 与许可声明不一致")
	}
	if b.ID == personal && (b.Source != xingceSource || !strings.Contains(b.License, "ERRRC")) {
		return b, nil, errors.New("行测题库的来源或许可不完整")
	}
	if b.ID != personal && strings.Contains(strings.ToLower(b.Source), "errrc") {
		return b, nil, errors.New("请使用行测专包")
	}
	if err = b.validate(); err != nil {
		return b, nil, err
	}
	names, err := mediaNames(b)
	if err != nil {
		return b, nil, err
	}
	if b.ID != personal && len(names) == 0 {
		return b, nil, errors.New("媒体 ZIP 未引用图片或音频，请使用纯文字 JSON")
	}
	expected := map[string]bool{"bank.json": true, "LICENSE": true}
	for _, name := range names {
		expected[archiveName(b.ID, name)] = true
	}
	for _, entry := range dir.File {
		if !expected[entry.Name] || !entry.Mode().IsRegular() {
			return b, nil, fmt.Errorf("多余、重复或无效的文件 %q", entry.Name)
		}
		delete(expected, entry.Name)
	}
	if len(expected) != 0 {
		return b, nil, errors.New("题库缺少图片或音频")
	}
	assets := Assets{}
	for _, name := range names {
		data, err := fs.ReadFile(dir, archiveName(b.ID, name))
		if err != nil {
			return b, nil, err
		}
		if trackPath.MatchString(name) {
			if audioType(name, data) == "" {
				return b, nil, fmt.Errorf("音频格式或内容无效 %s", name)
			}
			assets[name] = data
			continue
		}
		cfg, format, err := image.DecodeConfig(bytes.NewReader(data))
		if err != nil {
			return b, nil, fmt.Errorf("%s: %w", name, err)
		}
		if b.ID != personal {
			ext := strings.TrimPrefix(path.Ext(name), ".")
			if ext == "jpg" {
				ext = "jpeg"
			}
			if format != ext || cfg.Width <= 0 || cfg.Height <= 0 || int64(cfg.Width)*int64(cfg.Height) > 16_000_000 {
				return b, nil, fmt.Errorf("图片格式不符或像素过多 %s", name)
			}
			if _, _, err := image.Decode(bytes.NewReader(data)); err != nil {
				return b, nil, fmt.Errorf("配图 %s: %w", name, err)
			}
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

// Keep a conservative file budget: the review server rejects high file counts
// even for packages that pass the simulator and offline CLI checks.
const miniFileBudget = 96
const miniImageFiles = miniFileBudget - 5 // bank, HTML, practice, CSS, logo

func (s store) writePictures(z *zip.Writer, p *appBank, target string) error {
	archive := target == "bank"
	names, err := mediaNames(p.Bank)
	if err != nil {
		return err
	}
	if len(names) == 0 && p.ID != personal {
		return nil
	}
	// Store large images separately for lazy loading. Inline the remaining
	// images once per name, preserving their original bytes and MIME type.
	mini := target == "xiaohongshu"
	if mini && len(names) > miniImageFiles {
		sizes := make(map[string]int, len(names))
		for _, name := range names {
			var size int
			if err = s.QueryRow("SELECT length(body) FROM assets WHERE name=?", assetKey(p.ID, name)).Scan(&size); err != nil {
				return fmt.Errorf("配图 %s: %w", name, err)
			}
			sizes[name] = size
		}
		sort.SliceStable(names, func(i, j int) bool { return sizes[names[i]] > sizes[names[j]] })
	}
	p.Pictures = map[string]pictureInfo{}
	for i, name := range names {
		var data []byte
		if err = s.QueryRow("SELECT body FROM assets WHERE name=?", assetKey(p.ID, name)).Scan(&data); err != nil {
			return fmt.Errorf("配图 %s: %w", name, err)
		}
		filename := archiveName(p.ID, name)
		if trackPath.MatchString(name) {
			if target == "douyin" || mini {
				return errors.New("听力题请导出知晴题库或网页 ZIP，当前轻量端不支持音频")
			}
		} else if !archive {
			cfg, format, err := image.DecodeConfig(bytes.NewReader(data))
			if err != nil {
				return err
			}
			if mini && i >= miniImageFiles {
				path := "data:image/" + format + ";base64," + base64.StdEncoding.EncodeToString(data)
				p.Pictures[name] = pictureInfo{path, cfg.Width, cfg.Height}
				continue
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
