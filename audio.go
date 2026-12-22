package main

import (
	"bytes"
	"encoding/binary"
	"encoding/json"
	"errors"
	"fmt"
	"net/http"
	"path"
	"regexp"
	"strings"
	"time"
)

// A single track is also accepted as a string in hand-authored banks.
type Tracks []string

func (t *Tracks) UnmarshalJSON(data []byte) error {
	if len(data) > 0 && data[0] == '"' {
		var s string
		if err := json.Unmarshal(data, &s); err != nil {
			return err
		}
		*t = Tracks{s}
		return nil
	}
	return json.Unmarshal(data, (*[]string)(t))
}

var trackPath = regexp.MustCompile(`^audio/[A-Za-z0-9_-][A-Za-z0-9_.-]{0,160}\.(mp3|m4a|wav|ogg)$`)

func audioType(name string, data []byte) string {
	if len(data) < 12 || len(data) > 64<<20 {
		return ""
	}
	switch path.Ext(name) {
	case ".wav":
		if string(data[:4]) == "RIFF" && string(data[8:12]) == "WAVE" && len(data) > 44 && uint64(binary.LittleEndian.Uint32(data[4:]))+8 <= uint64(len(data)) && bytes.Contains(data[12:], []byte("fmt ")) && bytes.Contains(data[12:], []byte("data")) {
			return "audio/wav"
		}
	case ".mp3":
		if string(data[:3]) == "ID3" {
			size := 10
			for _, v := range data[6:10] {
				if v >= 128 {
					return ""
				}
			}
			size += int(data[6])<<21 | int(data[7])<<14 | int(data[8])<<7 | int(data[9])
			if size >= len(data) {
				return ""
			}
			data = data[size:]
		}
		for i := 0; i+4 < len(data) && i < 4096; i++ {
			if data[i] == 255 && data[i+1]&0xe6 == 0xe2 && data[i+2]&0xf0 != 0xf0 && data[i+2]&12 != 12 {
				return "audio/mpeg"
			}
		}
	case ".ogg":
		if string(data[:4]) == "OggS" && (bytes.Contains(data, []byte("OpusHead")) || bytes.Contains(data, []byte("vorbis"))) {
			return "audio/ogg"
		}
	case ".m4a":
		if string(data[4:8]) == "ftyp" && bytes.Contains(data, []byte("soun")) && !bytes.Contains(data, []byte("vide")) {
			return "audio/mp4"
		}
	}
	return ""
}

func (s store) audioHandler(w http.ResponseWriter, r *http.Request) {
	id, name := r.PathValue("id"), "audio/"+r.PathValue("file")
	if !slug.MatchString(id) || !trackPath.MatchString(name) {
		http.NotFound(w, r)
		return
	}
	var raw []byte
	if err := s.QueryRowContext(r.Context(), "SELECT body FROM assets WHERE name=?", assetKey(id, name)).Scan(&raw); err != nil {
		http.NotFound(w, r)
		return
	}
	typ := audioType(name, raw)
	if typ == "" {
		http.NotFound(w, r)
		return
	}
	w.Header().Set("Content-Type", typ)
	http.ServeContent(w, r, name, time.Time{}, bytes.NewReader(raw))
}

func validateMedia(q Question, exam bool) error {
	if (len(q.Audio) > 0 && exam) || len(q.Audio) > 50 || (q.Transcript != "" && len(q.Audio) == 0) {
		return errors.New("音轨数量、原文或题库类型无效")
	}
	for _, name := range q.Audio {
		if !trackPath.MatchString(name) {
			return fmt.Errorf("无效音轨 %q", name)
		}
	}
	if strings.Contains(q.Transcript, "[img:") {
		return errors.New("听力原文仅支持文字")
	}
	return nil
}
