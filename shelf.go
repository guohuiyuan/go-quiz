package main

import (
	"encoding/json"
	"net/http"
)

// Only project fields used by the shelf. Do not transfer question bodies,
// notes or the answer history to the browser when switching between banks.
type shelfCard struct {
	ID        string   `json:"id"`
	Title     string   `json:"title"`
	Source    string   `json:"source"`
	License   string   `json:"license"`
	Papers    int      `json:"papers"`
	Bins      [3]int   `json:"bins"`
	Count     int      `json:"count"`
	Unique    int      `json:"unique"`
	Practiced int      `json:"practiced"`
	Low       int      `json:"low"`
	High      int      `json:"high"`
	Sections  []string `json:"sections"`
	Sources   []string `json:"sources,omitempty"`
}

func (c *shelfCard) summarize(body, state []byte) error {
	var content struct {
		Source, License string
		PaperIndex      []struct{ Paper, OCRSource string }
		Questions       []struct {
			ID, Section, Paper, OCRSource string
			Rating                        int
		}
	}
	var progress struct {
		Data   map[string]struct{ N int }
		Levels map[string]int
	}
	if err := json.Unmarshal(body, &content); err != nil {
		return err
	}
	if err := json.Unmarshal(state, &progress); err != nil {
		return err
	}
	c.Source, c.License = content.Source, content.License
	seen, sections := map[string]bool{}, map[string]bool{}
	papers, sources := map[string]bool{}, map[string]bool{}
	for _, part := range content.PaperIndex {
		if part.Paper != "" {
			papers[part.Paper] = true
		}
		if part.OCRSource != "" && !sources[part.OCRSource] {
			sources[part.OCRSource] = true
			c.Sources = append(c.Sources, part.OCRSource)
		}
	}
	for _, q := range content.Questions {
		if len(content.PaperIndex) == 0 && q.Paper != "" {
			papers[q.Paper] = true
		}
		if q.OCRSource != "" && !sources[q.OCRSource] {
			sources[q.OCRSource] = true
			c.Sources = append(c.Sources, q.OCRSource)
		}
		if !sections[q.Section] {
			sections[q.Section] = true
			c.Sections = append(c.Sections, q.Section)
		}
		if seen[q.ID] {
			continue
		}
		seen[q.ID] = true
		if progress.Data[q.ID].N > 0 {
			c.Practiced++
		}
		r := q.Rating
		if v := progress.Levels[q.ID]; validRating(v) {
			r = v
		}
		switch {
		case r <= 1700:
			c.Bins[0]++
		case r <= 2000:
			c.Bins[1]++
		default:
			c.Bins[2]++
		}
		if c.Low == 0 || r < c.Low {
			c.Low = r
		}
		if r > c.High {
			c.High = r
		}
	}
	c.Unique = len(seen)
	c.Papers = len(papers)
	return nil
}

func (s store) shelf(w http.ResponseWriter, r *http.Request) {
	rows, err := s.QueryContext(r.Context(), `SELECT id,title,n,body,state FROM banks ORDER BY id=(SELECT v FROM preference WHERE k='current') DESC,rowid`)
	if err != nil {
		http.Error(w, err.Error(), 500)
		return
	}
	defer closeAndLog(rows)
	cards := []shelfCard{}
	for rows.Next() {
		var card shelfCard
		var body, state []byte
		if err := rows.Scan(&card.ID, &card.Title, &card.Count, &body, &state); err != nil {
			http.Error(w, err.Error(), 500)
			return
		}
		if retired(card.ID, card.Title) {
			continue
		}
		if err := card.summarize(body, state); err != nil {
			http.Error(w, err.Error(), 500)
			return
		}
		cards = append(cards, card)
	}
	if err := rows.Err(); err != nil {
		http.Error(w, err.Error(), 500)
		return
	}
	writeJSON(w, cards)
}
