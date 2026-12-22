package main

import (
	"database/sql"
	"errors"
	"io"
	"net/http"
	"strings"
	"unicode/utf8"
)

// Keep personal profile data outside the embedded files and exported question banks.
func (s store) profileRoutes(mux *http.ServeMux) {
	// This display preference is shared by all banks, independent of the WebView port.
	mux.HandleFunc("GET /platform-packaging", func(w http.ResponseWriter, r *http.Request) {
		var enabled bool
		if err := s.QueryRow("SELECT EXISTS(SELECT 1 FROM preference WHERE k='platform-packaging' AND v='true')").Scan(&enabled); err != nil {
			http.Error(w, "无法读取打包设置", 500)
			return
		}
		writeJSON(w, enabled)
	})
	mux.HandleFunc("POST /platform-packaging", func(w http.ResponseWriter, r *http.Request) {
		raw, err := io.ReadAll(http.MaxBytesReader(w, r.Body, 5))
		if err != nil || (string(raw) != "true" && string(raw) != "false") {
			http.Error(w, "打包设置无效", 400)
			return
		}
		if _, err = s.Exec("INSERT OR REPLACE INTO preference(k,v) VALUES('platform-packaging',?)", string(raw)); err != nil {
			http.Error(w, "无法保存打包设置", 500)
		}
	})
	for _, key := range []string{"avatar", "nickname"} {
		mux.HandleFunc("GET /"+key, func(w http.ResponseWriter, r *http.Request) {
			var data []byte
			err := s.QueryRow("SELECT v FROM preference WHERE k=?", key).Scan(&data)
			if errors.Is(err, sql.ErrNoRows) {
				if key == "avatar" {
					http.Redirect(w, r, "/logo.png", http.StatusFound)
				}
				return
			}
			if err != nil {
				http.Error(w, "无法读取资料", 500)
				return
			}
			typ := "text/plain; charset=utf-8"
			if key == "avatar" {
				typ = http.DetectContentType(data)
			}
			w.Header().Set("Content-Type", typ)
			writeBytes(w, data)
		})
		mux.HandleFunc("POST /"+key, func(w http.ResponseWriter, r *http.Request) {
			data, err := io.ReadAll(http.MaxBytesReader(w, r.Body, 3<<20))
			if err != nil {
				http.Error(w, "文件须小于 3 MiB", 400)
				return
			}
			if key == "avatar" {
				switch http.DetectContentType(data) {
				case "image/png", "image/jpeg", "image/webp":
				default:
					http.Error(w, "请选择 PNG、JPEG 或 WebP 图片", 400)
					return
				}
			} else if !utf8.Valid(data) || utf8.RuneCount(data) > 24 || strings.TrimSpace(string(data)) == "" {
				http.Error(w, "请输入 1–24 字昵称", 400)
				return
			}
			if _, err = s.Exec("INSERT OR REPLACE INTO preference VALUES(?,?)", key, data); err != nil {
				http.Error(w, "无法保存资料", 500)
			}
		})
	}
}
