package main

import (
	"archive/zip"
	"bytes"
	"encoding/json"
	"errors"
	"fmt"
	"html"
	"io/fs"
	"path"
	"regexp"
	"strings"
	"unicode/utf8"
)

// PaperPart references unique questions in the order of one original source.
type PaperPart struct {
	Paper     string            `json:"paper"`
	OCRSource string            `json:"ocrSource"`
	IDs       []string          `json:"ids"`
	Materials map[string]string `json:"materials,omitempty"`
}

type Bank struct {
	PaperIndex []PaperPart `json:"paperIndex,omitempty"`
	ID         string      `json:"id"`
	Title      string      `json:"title"`
	Source     string      `json:"source"`
	License    string      `json:"license"`
	Questions  []Question  `json:"questions"`
}
type Question struct {
	Audio       Tracks         `json:"audio,omitempty"`
	Transcript  string         `json:"transcript,omitempty"`
	Unit        string         `json:"unit,omitempty"`
	UnitType    string         `json:"unitType,omitempty"`
	Points      float64        `json:"points,omitempty"`
	ID          string         `json:"id"`
	Section     string         `json:"section"`
	Rating      int            `json:"rating"`
	Level       int            `json:"level,omitempty"` // Read old JSON banks only.
	Stem        string         `json:"stem"`
	Type        string         `json:"type,omitempty"`
	Tags        []KnowledgeTag `json:"tags,omitempty"`
	Blanks      [][]string     `json:"blanks,omitempty"`
	Options     []string       `json:"options,omitempty"`
	Answer      string         `json:"answer"`
	Explanation string         `json:"explanation"`
	Material    string         `json:"material,omitempty"`
	Paper       string         `json:"paper,omitempty"`
	OCRSource   string         `json:"ocrSource,omitempty"`
	Topic       string         `json:"topic,omitempty"`
	TopicID     string         `json:"topicId,omitempty"`
	TopicType   string         `json:"topicType,omitempty"`
}

const personal = "errrc-xingce"
const xingceSource = "ERRRC/xingcezhenti · https://github.com/ERRRC/xingcezhenti"

var slug = regexp.MustCompile(`^[a-z][a-z0-9-]{1,47}$`)
var key = regexp.MustCompile(`^[a-zA-Z0-9][a-zA-Z0-9_-]{0,63}$`)

func (b Bank) validate() error {
	if !slug.MatchString(b.ID) || strings.TrimSpace(b.Title) == "" || b.Source == "" || b.License == "" || len(b.Questions) == 0 {
		return errors.New("请检查题库 id、标题、来源、许可与题目列表")
	}
	seen := map[string]bool{}
	ratings := map[string]int{}
	topics := map[string][2]string{}
	for i, q := range b.Questions {
		if q.OCRSource != "" && (strings.TrimSpace(q.OCRSource) == "" || utf8.RuneCountInString(q.OCRSource) > 512 || strings.Contains(q.OCRSource, "[img:")) {
			return fmt.Errorf("第 %d 题资料出处无效", i+1)
		}
		k := q.ID + "\n" + q.Paper
		if seen[k] || !key.MatchString(q.ID) || q.ID == "constructor" || strings.TrimSpace(q.Section) == "" || strings.TrimSpace(q.Stem) == "" || !validRating(q.Rating) || q.Level != 0 {
			return fmt.Errorf("第 %d 题字段无效或编号重复 (%s)", i+1, q.ID)
		}
		if r, ok := ratings[q.ID]; ok && r != q.Rating {
			return fmt.Errorf("题号 %s 跨卷难度分不一致", q.ID)
		}
		ratings[q.ID] = q.Rating
		if err := q.validateTags(topics); err != nil {
			return fmt.Errorf("第 %d 题: %w", i+1, err)
		}
		if err := validateMedia(q, b.ID == personal); err != nil {
			return fmt.Errorf("第 %d 题: %w", i+1, err)
		}
		if q.Points < 0 || q.Points > 1000 {
			return fmt.Errorf("第 %d 题分值无效", i+1)
		}
		if err := q.validateResponse(); err != nil {
			return fmt.Errorf("第 %d 题: %w", i+1, err)
		}
		seen[k] = true
	}
	_, err := b.paperQuestions()
	return err
}

// Only paper-specific fields vary. Preserve the original positions used by
// saved attempts, including non-primary sources selected in the browser.
func (b Bank) paperQuestions() ([]Question, error) {
	if b.PaperIndex == nil {
		return b.Questions, nil
	}
	if b.ID != personal || len(b.PaperIndex) == 0 {
		return nil, errors.New("无效的原卷目录")
	}
	byID := make(map[string]*Question, len(b.Questions))
	for i := range b.Questions {
		q := &b.Questions[i]
		if byID[q.ID] != nil {
			return nil, errors.New("原卷目录要求每个题号唯一")
		}
		byID[q.ID] = q
	}
	seen := map[[2]string]bool{}
	primary := map[string]bool{}
	var out []Question
	for _, part := range b.PaperIndex {
		if len(part.IDs) == 0 || strings.TrimSpace(part.Paper) == "" || strings.TrimSpace(part.OCRSource) == "" || utf8.RuneCountInString(part.OCRSource) > 512 || strings.Contains(part.OCRSource, "[img:") {
			return nil, errors.New("原卷出处无效")
		}
		used := 0
		for _, id := range part.IDs {
			key := [2]string{part.Paper, id}
			if byID[id] == nil || seen[key] || len(out) >= 100000 {
				return nil, errors.New("原卷引用了未知、重复或过多的题号")
			}
			seen[key] = true
			q := *byID[id]
			if q.Paper == part.Paper && q.OCRSource == part.OCRSource {
				primary[id] = true
			}
			q.Paper, q.OCRSource = part.Paper, part.OCRSource
			if v, ok := part.Materials[id]; ok {
				q.Material = v
				used++
			}
			out = append(out, q)
		}
		if used != len(part.Materials) {
			return nil, errors.New("原卷材料题号无效")
		}
	}
	if len(primary) != len(byID) {
		return nil, errors.New("原卷目录缺少题目出处")
	}
	return out, nil
}

type Assets map[string][]byte

func decode(data []byte) (Bank, Assets, error) {
	if bytes.HasPrefix(data, []byte("PK")) {
		z, err := zip.NewReader(bytes.NewReader(data), int64(len(data)))
		if err != nil {
			return Bank{}, nil, err
		}
		var size uint64
		root := "."
		for _, f := range z.File {
			limit := uint64(8 << 20)
			if f.Name == "bank.json" || strings.HasPrefix(f.Name, "audio/") || strings.HasPrefix(f.Name, "assets/audio/") {
				limit = 64 << 20
			}
			if f.UncompressedSize64 > limit || len(z.File) > 20000 {
				return Bank{}, nil, errors.New("压缩包条目超限")
			}
			size += f.UncompressedSize64
			if size > 256<<20 {
				return Bank{}, nil, errors.New("解压大小超限")
			}
			if path.Base(f.Name) == "LICENSE" {
				root = path.Dir(f.Name)
			}
		}
		if _, err := fs.Stat(z, "bank.json"); err == nil {
			return readConverted(z)
		}
		if _, err := fs.Stat(z, "manifest.json"); err == nil {
			return decodeESQ(z)
		}
		dir, err := fs.Sub(z, root)
		if err != nil {
			return Bank{}, nil, err
		}
		return xingce(dir)
	}
	var b Bank
	if err := json.Unmarshal(bytes.TrimPrefix(data, []byte{239, 187, 191}), &b); err != nil {
		return b, nil, err
	}
	if b.ID == personal || strings.Contains(strings.ToLower(b.Source), "errrc") {
		return b, nil, errors.New("请导入包含配图与许可的行测题库 ZIP")
	}
	if names, err := mediaNames(b); err != nil || len(names) > 0 {
		return b, nil, errors.New("含图片或听力的题库请导入带媒体、bank.json 与 LICENSE 的 ZIP")
	}
	upgradeQuestions(&b, nil)
	return b, nil, b.validate()
}

var heading = regexp.MustCompile(`(?m)^#{2,3} (?:材料 \d+|第 \d+ 题[　 \t]*<sub>qid (\d+) · (.*?)</sub>)[ \t]*$`)
var option = regexp.MustCompile(`(?m)^- \*\*([A-H])\*\*\. `)
var picture = regexp.MustCompile(`<img [^>]*src="\.\./90-图片/((?:题目图|公式图)/[a-zA-Z0-9.-]+)"[^>]*>`)
var tags = regexp.MustCompile(`</?(?:p|u|br)\s*/?>`)
var prop = regexp.MustCompile(`(?m)^(模块|试卷|题数): "(.+)"$`)

func plain(s string) string {
	s = picture.ReplaceAllString(s, "[img:$1]")
	s = strings.NewReplacer("</p>", "\n", "<br>", "\n", "<br/>", "\n", "<br />", "\n").Replace(s)
	return strings.TrimSpace(html.UnescapeString(tags.ReplaceAllString(s, "")))
}
func parsePaper(s string) ([]Question, error) {
	s = strings.ReplaceAll(s, "\r\n", "\n")
	fields := map[string]string{}
	for _, v := range prop.FindAllStringSubmatch(s, -1) {
		fields[v[1]] = v[2]
	}
	var out []Question
	var material string
	offsets := heading.FindAllStringSubmatchIndex(s, -1)
	if len(offsets) == 0 || fields["试卷"] == "" {
		return nil, errors.New("无法识别试卷标题")
	}
	for i, h := range offsets {
		end := len(s)
		if i+1 < len(offsets) {
			end = offsets[i+1][0]
		}
		body := strings.TrimSuffix(strings.TrimSpace(s[h[1]:end]), "---")
		if h[2] < 0 {
			material = plain(body)
			continue
		}
		q := Question{ID: s[h[2]:h[3]], Topic: s[h[4]:h[5]], Section: fields["模块"], Paper: fields["试卷"], Material: material}
		text, solution, ok := strings.Cut(body, "**答案**：")
		if !ok {
			return nil, fmt.Errorf("题 %s 缺少答案", q.ID)
		}
		a, e, _ := strings.Cut(solution, "**官方解析**")
		q.Answer = strings.TrimSpace(a)
		q.Explanation = plain(e)
		parts := option.Split(text, -1)
		q.Stem = plain(parts[0])
		for _, v := range parts[1:] {
			q.Options = append(q.Options, plain(strings.TrimSuffix(strings.TrimSpace(v), "✅")))
		}
		if strings.Contains(q.Stem, "- （选项）[]") {
			q.Stem = strings.TrimSpace(strings.ReplaceAll(q.Stem, "- （选项）[]", ""))
			q.Options = []string{"正确", "错误"}
		}
		q.Rating = estimate(q)
		out = append(out, q)
	}
	if n, ok := fields["题数"]; ok && n != fmt.Sprint(len(out)) {
		return nil, fmt.Errorf("%s · %s 应有 %s 题，实际解析 %d 题", fields["试卷"], fields["模块"], n, len(out))
	}
	return out, nil
}
func xingce(dir fs.FS) (Bank, Assets, error) {
	b := Bank{ID: personal, Title: "行测真题", Source: xingceSource}
	license, err := fs.ReadFile(dir, "LICENSE")
	if err != nil || !bytes.Contains(license, []byte("ERRRC")) {
		return b, nil, errors.New("需要带有原始 LICENSE 的 ERRRC/xingcezhenti 仓库")
	}
	b.License = string(license)
	files, err := fs.Glob(dir, "0[1-6]-*/*.md")
	if err != nil {
		return b, nil, err
	}
	assets := Assets{}
	for _, name := range files {
		if path.Base(name) == "README.md" {
			continue
		}
		data, err := fs.ReadFile(dir, name)
		if err != nil {
			return b, nil, err
		}
		qs, err := parsePaper(string(data))
		if err != nil {
			return b, nil, fmt.Errorf("%s: %w", name, err)
		}
		for i := range qs {
			qs[i].OCRSource = name
		}
		b.Questions = append(b.Questions, qs...)
		for _, v := range picture.FindAllStringSubmatch(string(data), -1) {
			if _, ok := assets[v[1]]; ok {
				continue
			}
			img, err := fs.ReadFile(dir, "90-图片/"+v[1])
			if err != nil {
				return b, nil, err
			}
			assets[v[1]] = img
		}
	}
	b.shareEstimates()
	return b, assets, b.validate()
}
