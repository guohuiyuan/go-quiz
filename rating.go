package main

import (
	"encoding/json"
	"regexp"
	"strings"
	"unicode/utf8"
)

var imageToken = regexp.MustCompile(`\[img:[^\]]+\]`)

const minRating, maxRating = 800, 4000

func validRating(r int) bool { return r >= minRating && r <= maxRating }

var legacy = [...]int{0, 1000, 1150, 1300, 1450, 1600, 1800, 2000, 2200}

// estimate supplies a provisional difficulty when the source has no item statistics.
// Text length is only a rough proxy. Keep image filenames out of the length signal.
func estimate(q Question) int {
	length := func(s string) int {
		return utf8.RuneCountInString(strings.TrimSpace(imageToken.ReplaceAllString(s, "")))
	}
	score := 900 + min(600, length(q.Explanation)) + min(220, length(q.Stem)/2)
	if q.Section == "数量关系" {
		score += 240
	}
	if q.Material != "" {
		score += 170
	}
	if strings.Contains(q.Stem, "[img:") {
		score += 100
	}
	score += min(300, strings.Count(q.Explanation, "[img:公式图/")*45)
	score += min(300, 120*max(0, len(q.Answer)-1))
	return ((score + 5) / 10) * 10
}

func upgradeQuestions(b *Bank, defaults map[string]Question) {
	for i := range b.Questions {
		q := &b.Questions[i]
		if q.Level < 1 || q.Level >= len(legacy) || q.Rating != 0 {
			continue
		}
		q.Rating = legacy[q.Level]
		q.Level = 0
		if b.ID == personal {
			q.Rating = estimate(*q)
		} else if def, ok := defaults[q.ID]; ok && def.Stem == q.Stem {
			q.Rating = def.Rating
		}
	}
}

// A question can occur in several papers with different explanations.
// Keep the first estimate, matching the default order used by the practice list.
func (b *Bank) shareEstimates() {
	byID := make(map[string]int)
	for i := range b.Questions {
		q := &b.Questions[i]
		if r, exists := byID[q.ID]; exists {
			q.Rating = r
		} else {
			byID[q.ID] = q.Rating
		}
	}
}

// Preserve question order and attempt indices. Do not reimport a bank to migrate it.
func (s store) migrateRatings(defaults map[string]map[string]Question) error {
	tx, err := s.Begin()
	if err != nil {
		return err
	}
	defer rollback(tx)
	var version int
	if err = tx.QueryRow("PRAGMA user_version").Scan(&version); err != nil {
		return err
	}
	if version >= 1 {
		return nil
	}
	rows, err := tx.Query("SELECT id FROM banks")
	if err != nil {
		return err
	}
	var ids []string
	for rows.Next() {
		var id string
		if err = rows.Scan(&id); err != nil {
			closeAndLog(rows)
			return err
		}
		ids = append(ids, id)
	}
	if err = rows.Err(); err != nil {
		return err
	}
	if err = rows.Close(); err != nil {
		return err
	}
	for _, id := range ids {
		var data, raw []byte
		if err = tx.QueryRow("SELECT body,state FROM banks WHERE id=?", id).Scan(&data, &raw); err != nil {
			return err
		}
		var b Bank
		if err = json.Unmarshal(data, &b); err != nil {
			return err
		}
		upgradeQuestions(&b, defaults[id])
		if id == personal {
			b.shareEstimates()
		}
		if err = b.validate(); err != nil {
			return err
		}
		if data, err = json.Marshal(b); err != nil {
			return err
		}
		var state map[string]json.RawMessage
		if err = json.Unmarshal(raw, &state); err != nil {
			return err
		}
		if old, ok := state["levels"]; ok {
			var overrides map[string]int
			if err = json.Unmarshal(old, &overrides); err != nil {
				return err
			}
			for k, r := range overrides {
				if r >= 1 && r < len(legacy) {
					overrides[k] = legacy[r]
				}
			}
			state["levels"], err = json.Marshal(overrides)
			if err != nil {
				return err
			}
			if raw, err = json.Marshal(state); err != nil {
				return err
			}
		}
		if _, err = tx.Exec("UPDATE banks SET body=?,state=? WHERE id=?", data, string(raw), id); err != nil {
			return err
		}
	}
	if _, err = tx.Exec("PRAGMA user_version=1"); err != nil {
		return err
	}
	return tx.Commit()
}
