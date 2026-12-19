//go:build bundled

package main

import (
	"bytes"
	"crypto/sha256"
	"database/sql"
	"encoding/json"
	"fmt"
	"reflect"
	"strings"
)

// Digest of the previous official bank's stored JSON, with escaped CRLF
// normalized for copies imported from different platforms.
const priorXingceBody = "15d26a86d3617452e75f2aad5dcb3493ca8ed6ab0583b209b819f55e639abccf"

func (s store) syncBundledRatings(raw []byte) error {
	const marker = "xingce-ratings-reviewed"
	revision := fmt.Sprintf("%x", sha256.Sum256(raw))
	var seen string
	err := s.QueryRow("SELECT v FROM preference WHERE k=?", marker).Scan(&seen)
	if err != nil && err != sql.ErrNoRows {
		return err
	}
	if seen == revision {
		return nil
	}

	var original []byte
	if err = s.QueryRow("SELECT body FROM banks WHERE id=?", personal).Scan(&original); err != nil {
		return err
	}
	normalized := bytes.ReplaceAll(original, []byte(`\r\n`), []byte(`\n`))
	if fmt.Sprintf("%x", sha256.Sum256(normalized)) == priorXingceBody {
		updated, _, err := decode(raw)
		if err != nil {
			return err
		}
		body, err := withBundledRatings(original, updated)
		if err != nil {
			return err
		}
		if body != nil {
			// Never overwrite an import that raced startup, or touch the separate state column.
			if _, err = s.Exec("UPDATE banks SET body=? WHERE id=? AND body=?", body, personal, original); err != nil {
				return err
			}
		}
	}
	_, err = s.Exec("INSERT OR REPLACE INTO preference(k,v) VALUES (?,?)", marker, revision)
	return err
}

func withBundledRatings(original []byte, next Bank) ([]byte, error) {
	var installed Bank
	if err := json.Unmarshal(original, &installed); err != nil {
		return nil, err
	}
	if len(installed.Questions) != len(next.Questions) {
		return nil, nil
	}
	if strings.ReplaceAll(installed.License, "\r\n", "\n") != strings.ReplaceAll(next.License, "\r\n", "\n") {
		return nil, nil
	}
	next.License = installed.License
	for i, q := range next.Questions {
		installed.Questions[i].Rating = q.Rating
	}
	// Index-based attempts are only portable if the entire question sequence is identical.
	if !reflect.DeepEqual(installed, next) {
		return nil, nil
	}
	return json.Marshal(installed)
}
