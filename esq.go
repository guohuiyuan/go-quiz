package main

import (
	"archive/zip"
	"bytes"
	"crypto/sha256"
	"encoding/json"
	"errors"
	"fmt"
	"image"
	"io/fs"
	"path"
	"regexp"
	"strings"
)

// Convert the public ESQ interchange format without extracting untrusted files.
type esqBlock struct {
	Type, Text, Caption, AssetID string
	Rows                         [][]string
}
type esqOption struct {
	Key, Content  string
	ContentBlocks []esqBlock
}
type esqSlot struct {
	Type, Label string
	Number      int
}
type esqUnit struct {
	UnitKey, Title, Instructions, Type, Subtype string
	Passage                                     struct{ Blocks []esqBlock }
	Candidates                                  []esqOption
	FixedSlots                                  []esqSlot
	LegacySlots                                 []esqSlot `json:"fixed_slots"`
	QuestionAudioBlocks                         []esqBlock
	ListeningTracks                             []esqBlock
	Questions                                   []json.RawMessage
}
type esqAsset struct {
	AssetID, Path, MediaType, SHA256 string
	Size                             *int
	Bytes                            int
}
type esqReader struct {
	z      *zip.Reader
	names  map[string]string
	assets Assets
	budget int
}

func esqID(prefix, s string) string {
	return fmt.Sprintf("%s-%x", prefix, sha256.Sum256([]byte(s)))[:len(prefix)+1+24]
}
func (e *esqReader) read(name string, dst any) error {
	if !fs.ValidPath(name) || !strings.HasSuffix(name, ".json") {
		return errors.New("ESQ 引用路径无效")
	}
	raw, err := fs.ReadFile(e.z, name)
	if err != nil {
		return err
	}
	if err = json.Unmarshal(bytes.TrimPrefix(raw, []byte{239, 187, 191}), dst); err != nil {
		return fmt.Errorf("%s: %w", name, err)
	}
	return nil
}
func (e *esqReader) media() error {
	if _, err := fs.Stat(e.z, "assets/index.json"); err != nil {
		return nil
	}
	var raw json.RawMessage
	if err := e.read("assets/index.json", &raw); err != nil {
		return err
	}
	var idx struct{ Assets []esqAsset }
	var err error
	if raw[0] == '[' {
		err = json.Unmarshal(raw, &idx.Assets)
	} else {
		err = json.Unmarshal(raw, &idx)
	}
	if err != nil {
		return err
	}
	paths := map[string]bool{}
	for _, a := range idx.Assets {
		if !fs.ValidPath(a.Path) || paths[a.Path] || a.AssetID == "" || e.names[a.AssetID] != "" {
			return errors.New("ESQ 媒体标识或路径重复、无效")
		}
		paths[a.Path] = true
		raw, err := fs.ReadFile(e.z, a.Path)
		size := a.Bytes
		if a.Size != nil {
			size = *a.Size
		}
		if err != nil || len(raw) != size || !strings.EqualFold(fmt.Sprintf("%x", sha256.Sum256(raw)), a.SHA256) {
			return fmt.Errorf("ESQ 资源校验失败 %s", a.Path)
		}
		name := esqID("asset", a.AssetID) + strings.ToLower(path.Ext(a.Path))
		switch {
		case strings.HasPrefix(a.Path, "assets/audio/"):
			name = "audio/" + name
			if !strings.HasPrefix(a.MediaType, "audio/") || !trackPath.MatchString(name) || audioType(name, raw) == "" {
				return fmt.Errorf("ESQ 音轨无效 %s", a.Path)
			}
		case strings.HasPrefix(a.Path, "assets/images/"):
			name = "images/" + name
			cfg, kind, err := image.DecodeConfig(bytes.NewReader(raw))
			if err != nil || !customPicture.MatchString(name) || "image/"+kind != a.MediaType || int64(cfg.Width)*int64(cfg.Height) > 16000000 {
				return fmt.Errorf("ESQ 图片无效 %s", a.Path)
			}
			if _, _, err = image.Decode(bytes.NewReader(raw)); err != nil {
				return err
			}
		default:
			return errors.New("ESQ 媒体文件夹无效")
		}
		e.names[a.AssetID] = name
		e.assets[name] = raw
	}
	return nil
}

var blankToken = regexp.MustCompile(`\{\{blank:(\d+)\}\}`)

func (e *esqReader) blocks(list []esqBlock, tracks *Tracks) (string, error) {
	var parts []string
	for _, b := range list {
		switch b.Type {
		case "paragraph", "quote", "":
			if b.AssetID == "" {
				parts = append(parts, b.Text)
				continue
			}
			fallthrough
		case "image", "audio":
			name := e.names[b.AssetID]
			if name == "" || (b.Type == "image") != strings.HasPrefix(name, "images/") {
				return "", fmt.Errorf("ESQ 缺少媒体 %s", b.AssetID)
			}
			if b.Type == "image" {
				parts = append(parts, "[img:"+name+"] "+b.Caption)
			} else {
				seen := false
				for _, v := range *tracks {
					if v == name {
						seen = true
					}
				}
				if !seen {
					*tracks = append(*tracks, name)
				}
			}
		case "table":
			parts = append(parts, b.Caption)
			for _, row := range b.Rows {
				parts = append(parts, strings.Join(row, "　│　"))
			}
		case "separator":
			parts = append(parts, "────")
		default:
			return "", fmt.Errorf("不支持的 ESQ 内容块 %s", b.Type)
		}
	}
	return blankToken.ReplaceAllString(strings.TrimSpace(strings.Join(parts, "\n\n")), "（$1）____"), nil
}

var esqFile = regexp.MustCompile(`(?i)\.(json|txt|md|mp3|ogg|m4a|wav|png|jpg|jpeg)$`)

func decodeESQ(z *zip.Reader) (Bank, Assets, error) {
	var b Bank
	fail := func(err error) (Bank, Assets, error) { return Bank{}, nil, fmt.Errorf("ESQ 导入失败：%w", err) }
	seen := map[string]bool{}
	for _, f := range z.File {
		n := strings.TrimSuffix(f.Name, "/")
		if !fs.ValidPath(n) || (f.Mode().IsRegular() && !esqFile.MatchString(n) && n != "LICENSE") || strings.ContainsAny(n, "\\:") || seen[n] || f.Flags&1 != 0 || (!f.Mode().IsRegular() && !f.Mode().IsDir()) {
			return fail(errors.New("文件名或 ZIP 类型无效"))
		}
		seen[n] = true
	}
	e := esqReader{z, map[string]string{}, Assets{}, 64 << 20}
	var m struct {
		Format, SchemaVersion, PackageID, ContentVersion, Title, Publisher string
		Subject                                                            string
		License                                                            struct{ SPDX, Notice string }
		Source                                                             struct{ Description string }
		Papers                                                             []struct {
			PaperKey, Path, AnswerPath, LabelPath string
			ListeningTracks                       []esqBlock
		}
	}
	if err := e.read("manifest.json", &m); err != nil {
		return fail(err)
	}
	if m.Format != "esq" || (m.SchemaVersion != "1.0" && m.SchemaVersion != "1.1") || m.PackageID == "" || len(m.Papers) == 0 || len(m.Papers) > 100 {
		return fail(errors.New("仅支持 ESQ 1.0 或 1.1 试卷"))
	}
	b.ID = esqID("esq", m.PackageID)
	b.Title = m.Title
	if b.Title == "" {
		b.Title = m.PackageID
	}
	b.Source = strings.TrimSpace(strings.Join([]string{"ESQ", m.PackageID, m.ContentVersion, m.Publisher, m.Source.Description}, " "))
	b.License = strings.TrimSpace(m.License.SPDX + " " + m.License.Notice)
	if seen["LICENSE.txt"] {
		raw, err := fs.ReadFile(z, "LICENSE.txt")
		if err != nil {
			return fail(err)
		}
		b.License = strings.TrimSpace(b.License + "\n" + string(raw))
	}
	if b.License == "" {
		b.License = "源题库未提供许可，请核实使用范围。"
	}
	if err := e.media(); err != nil {
		return fail(err)
	}
	keys := map[string]bool{}
	for _, d := range m.Papers {
		sourceFile := d.Path
		if m.Subject != "" {
			sourceFile = m.Subject + " · " + sourceFile
		}
		var p struct {
			PaperKey, Title string
			Year            int
			Units           []json.RawMessage
			ListeningTracks []esqBlock
		}
		var a struct {
			PaperKey string
			Answers  map[string]json.RawMessage
		}
		var labels struct {
			PaperKey string
			Labels   map[string]struct {
				QuestionContentHash, PrimarySkill string
				SecondarySkills                   []string
			}
		}
		if err := e.read(d.Path, &p); err != nil {
			return fail(err)
		}
		if err := e.read(d.AnswerPath, &a); err != nil {
			return fail(err)
		}
		if p.PaperKey == "" || d.PaperKey != p.PaperKey || p.PaperKey != a.PaperKey || keys["p:"+p.PaperKey] || len(p.Units) == 0 {
			return fail(errors.New("试卷标识重复、缺失或与答案不符"))
		}
		keys["p:"+p.PaperKey] = true
		if d.LabelPath != "" {
			if err := e.read(d.LabelPath, &labels); err != nil {
				return fail(err)
			}
		}
		if p.Title == "" {
			p.Title = p.PaperKey
		}
		if p.Year > 0 && !strings.Contains(p.Title, fmt.Sprint(p.Year)) {
			p.Title = fmt.Sprintf("%d · %s", p.Year, p.Title)
		}
		for _, rawUnit := range p.Units {
			var u esqUnit
			if err := json.Unmarshal(rawUnit, &u); err != nil {
				return fail(err)
			}
			if u.UnitKey == "" || keys["u:"+u.UnitKey] || len(u.Questions) == 0 {
				return fail(errors.New("空篇目或重复的篇目标识"))
			}
			keys["u:"+u.UnitKey] = true
			var tracks Tracks
			passage, err := e.blocks(u.Passage.Blocks, &tracks)
			if err != nil {
				return fail(err)
			}
			if _, err = e.blocks(append(u.QuestionAudioBlocks, u.ListeningTracks...), &tracks); err != nil {
				return fail(err)
			}
			if len(tracks) == 0 && strings.Contains(u.Type, "listening") {
				list := p.ListeningTracks
				if len(list) == 0 {
					list = d.ListeningTracks
				}
				if _, err = e.blocks(list, &tracks); err != nil {
					return fail(err)
				}
			}
			slots := u.FixedSlots
			if len(slots) == 0 {
				slots = u.LegacySlots
			}
			var order []string
			for _, s := range slots {
				if s.Type == "fixed" {
					order = append(order, s.Label)
				} else {
					order = append(order, fmt.Sprintf("(%d)", s.Number))
				}
			}
			material := strings.TrimSpace(u.Instructions + "\n" + strings.Join(order, " → ") + "\n" + passage)
			if u.Title == "" {
				u.Title = u.UnitKey
			}
			section := map[string]string{"reading": "阅读理解", "cloze": "完形填空", "part_b": "Part B", "listening": "听力", "word_bank": "选词填空", "paragraph_matching": "段落匹配"}[u.Type]
			if section == "" {
				section = u.Type
			}
			var context struct{ Passage any }
			if len(labels.Labels) > 0 {
				if err := json.Unmarshal(rawUnit, &context); err != nil {
					return fail(err)
				}
			}
			for _, rawQ := range u.Questions {
				var item struct {
					QuestionKey, Stem, Type string
					Number                  int
					Score                   float64
					Options                 []esqOption
					StemBlocks              []esqBlock
				}
				if err := json.Unmarshal(rawQ, &item); err != nil {
					return fail(err)
				}
				var answer struct {
					CorrectOption, Explanation string
					Score                      float64
				}
				rawA := a.Answers[item.QuestionKey]
				if item.QuestionKey == "" || keys["q:"+item.QuestionKey] || json.Unmarshal(rawA, &answer) != nil || answer.CorrectOption == "" {
					return fail(fmt.Errorf("缺少答案或题号重复 %s", item.QuestionKey))
				}
				keys["q:"+item.QuestionKey] = true
				q := Question{ID: esqID("q", item.QuestionKey), Paper: p.Title, OCRSource: sourceFile, Unit: u.Title, UnitType: u.Type, Material: material, Section: section, Type: "single", Audio: append(Tracks{}, tracks...), Points: answer.Score, Rating: 1600, Explanation: answer.Explanation}
				if q.Points == 0 {
					q.Points = item.Score
				}
				stem, err := e.blocks(item.StemBlocks, &q.Audio)
				if err != nil {
					return fail(err)
				}
				if stem == "" {
					stem = item.Stem
				}
				q.Stem = strings.TrimSpace(fmt.Sprintf("%d. %s", item.Number, stem))
				if stem == "" {
					q.Stem = fmt.Sprintf("第 %d 题，选择合适的选项。", item.Number)
				}
				if len(item.Options) == 0 {
					item.Options = u.Candidates
				}
				opts := map[string]bool{}
				for i, o := range item.Options {
					k := strings.ToUpper(o.Key)
					if k == "" || opts[k] || i >= 26 {
						return fail(errors.New("选项键重复或数量超限"))
					}
					opts[k] = true
					text, err := e.blocks(o.ContentBlocks, &q.Audio)
					if err != nil {
						return fail(err)
					}
					if text == "" {
						text = o.Content
					}
					q.Options = append(q.Options, text)
					if k == strings.ToUpper(answer.CorrectOption) {
						q.Answer = string(rune('A' + i))
					}
				}
				if len(q.Audio) > 0 {
					q.Section = "听力"
					q.Material = u.Instructions
					q.Transcript = imageToken.ReplaceAllString(passage, "")
					if pictures := imageToken.FindAllString(passage, -1); len(pictures) > 0 {
						q.Material += "\n" + strings.Join(pictures, "\n")
					}
				}
				if strings.Contains(u.Type, "listening") && len(q.Audio) == 0 {
					return fail(fmt.Errorf("%s 缺少听力音轨", u.Title))
				}
				if q.Explanation == "" {
					q.Explanation = "原题库给出的正确选项为 " + answer.CorrectOption + "。"
				}
				if l, ok := labels.Labels[item.QuestionKey]; ok && labels.PaperKey == p.PaperKey && esqHash(context.Passage, rawQ, rawA) == l.QuestionContentHash {
					for _, skill := range append([]string{l.PrimarySkill}, l.SecondarySkills...) {
						if strings.TrimSpace(skill) != "" && !opts["tag:"+skill] {
							q.Tags = append(q.Tags, KnowledgeTag{Name: skill})
							opts["tag:"+skill] = true
						}
					}
				}
				e.budget -= len(material) + len(q.Stem) + len(q.Explanation) + len(q.Transcript) + len(strings.Join(q.Options, "")) + len(p.Title) + len(sourceFile) + len(q.Unit) + 1024
				if e.budget < 0 {
					return fail(errors.New("展开后的题库过大"))
				}
				b.Questions = append(b.Questions, q)
			}
		}
	}
	if err := b.validate(); err != nil {
		return fail(err)
	}
	names, err := mediaNames(b)
	if err != nil {
		return fail(err)
	}
	assets := Assets{}
	for _, n := range names {
		if e.assets[n] == nil {
			return fail(errors.New("媒体未声明"))
		}
		assets[n] = e.assets[n]
	}
	return b, assets, nil
}

func esqHash(passage any, question, answer json.RawMessage) string {
	var q, a map[string]any
	if json.Unmarshal(question, &q) != nil || json.Unmarshal(answer, &a) != nil {
		return ""
	}
	fields := map[string]any{}
	for _, k := range []string{"questionKey", "number", "type", "stem", "stemBlocks", "options", "score", "metadata"} {
		fields[k] = q[k]
	}
	var buf bytes.Buffer
	enc := json.NewEncoder(&buf)
	enc.SetEscapeHTML(false)
	if enc.Encode(map[string]any{"passage": passage, "question": fields, "answer": a}) != nil {
		return ""
	}
	return fmt.Sprintf("%x", sha256.Sum256(bytes.TrimSuffix(buf.Bytes(), []byte("\n"))))
}
