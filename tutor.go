package main

import (
	"database/sql"
	"encoding/json"
	"net/http"
	"net/url"
)

type tutorSettings struct {
	Active int `json:"active"`
	List   []struct {
		Name        string  `json:"name"`
		Base        string  `json:"base"`
		Protocol    string  `json:"protocol"`
		Model       string  `json:"model"`
		Temperature float64 `json:"temperature"`
	} `json:"list"`
}

func (s store) learningRoutes(mux *http.ServeMux) {
	mux.HandleFunc("GET /tutor-settings", func(w http.ResponseWriter, r *http.Request) {
		raw := `{"list":[],"active":0}`
		if err := s.QueryRow("SELECT v FROM preference WHERE k='tutor'").Scan(&raw); err != nil && err != sql.ErrNoRows {
			http.Error(w, "配置读取失败", 500)
			return
		}
		writeBytes(w, []byte(raw))
	})
	mux.HandleFunc("POST /tutor-settings", func(w http.ResponseWriter, r *http.Request) {
		var settings tutorSettings
		d := json.NewDecoder(http.MaxBytesReader(w, r.Body, 32<<10))
		d.DisallowUnknownFields()
		if d.Decode(&settings) != nil || settings.List == nil || settings.Active < 0 || settings.Active >= max(1, len(settings.List)) {
			http.Error(w, "配置无效", 400)
			return
		}
		for _, item := range settings.List {
			url, err := url.Parse(item.Base)
			if err != nil || url.Host == "" || url.User != nil || url.RawQuery != "" || url.Fragment != "" || (url.Scheme != "https" && (url.Scheme != "http" || (url.Hostname() != "localhost" && url.Hostname() != "127.0.0.1"))) {
				http.Error(w, "服务地址无效", 400)
				return
			}
		}
		data, _ := json.Marshal(settings)
		if _, err := s.Exec("INSERT OR REPLACE INTO preference VALUES('tutor',?)", string(data)); err != nil {
			http.Error(w, "无法保存配置", 500)
		}
	})
}
