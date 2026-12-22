package main

import (
	"encoding/json"
	"errors"
	"fmt"
	"strings"
)

type KnowledgeTag struct {
	ID   string `json:"id,omitempty"`
	Name string `json:"name"`
	Type string `json:"type,omitempty"`
}

// Plain names are allowed for banks without a taxonomy.
func (t *KnowledgeTag) UnmarshalJSON(raw []byte) error {
	if len(raw) > 0 && raw[0] == '"' {
		*t = KnowledgeTag{}
		return json.Unmarshal(raw, &t.Name)
	}
	type tag KnowledgeTag
	return json.Unmarshal(raw, (*tag)(t))
}

func (q Question) knowledgeTags() []KnowledgeTag {
	if len(q.Tags) > 0 {
		return q.Tags
	}
	if q.Topic != "" || q.TopicID != "" || q.TopicType != "" {
		return []KnowledgeTag{{q.TopicID, q.Topic, q.TopicType}}
	}
	return nil
}

func (q Question) validateTags(topics map[string][2]string) error {
	if len(q.Tags) > 0 && (q.Topic != "" || q.TopicID != "" || q.TopicType != "") {
		return errors.New("tags 不能与旧知识点字段混用")
	}
	seen := map[string]bool{}
	for _, t := range q.knowledgeTags() {
		name := strings.TrimSpace(t.Name)
		if name == "" || strings.Contains(name, "[img:") {
			return errors.New("知识点名称无效")
		}
		k := "name:" + name
		if t.ID != "" || t.Type != "" {
			if !key.MatchString(t.ID) {
				return errors.New("知识点编号无效")
			}
			switch t.Type {
			case "conceptual", "procedural", "reasoning", "application", "modeling":
			default:
				return errors.New("知识点类型无效")
			}
			pair := [2]string{t.Name, t.Type}
			if prior, ok := topics[t.ID]; ok && prior != pair {
				return fmt.Errorf("知识点 %s 的名称或类型不一致", t.ID)
			}
			topics[t.ID] = pair
			k = t.ID
		}
		if seen[k] {
			return fmt.Errorf("知识点 %s 重复", t.Name)
		}
		seen[k] = true
	}
	return nil
}

func (q Question) validateResponse() error {
	if strings.TrimSpace(q.Answer) == "" || strings.Contains(q.Answer, "[img:") {
		return errors.New("请提供文本答案，配图放入解析")
	}
	if q.Type != "fill" && q.Blanks != nil {
		return errors.New("仅填空题可设置 blanks")
	}
	switch q.Type {
	case "", "single", "multiple", "boolean":
		n := len(q.Options)
		if n < 2 || n > 26 || q.Type == "boolean" && n != 2 {
			return errors.New("选项数量无效")
		}
		if (q.Type == "boolean" || q.Type == "single") && len(q.Answer) != 1 || q.Type == "multiple" && len(q.Answer) < 2 {
			return errors.New("答案数量与题型不符")
		}
		last := '@'
		for _, c := range q.Answer {
			if c <= last || int(c-'A') >= n {
				return errors.New("答案须为升序选项字母")
			}
			last = c
		}
		for _, o := range q.Options {
			if strings.TrimSpace(o) == "" {
				return errors.New("有空选项")
			}
		}
		return nil
	case "fill":
		if q.Blanks != nil && len(q.Blanks) == 0 {
			return errors.New("blanks 不能为空")
		}
		for _, alternatives := range q.Blanks {
			if len(alternatives) == 0 {
				return errors.New("每空至少提供一个答案")
			}
			for _, a := range alternatives {
				if strings.TrimSpace(a) == "" || strings.Contains(a, "[img:") {
					return errors.New("填空答案无效")
				}
			}
		}
	case "short", "solution", "calculation", "proof", "essay", "analysis", "translation", "drawing", "open":
	default:
		return fmt.Errorf("未知题型 %q", q.Type)
	}
	if len(q.Options) != 0 {
		return errors.New("非选择题不能有选项")
	}
	return nil
}
