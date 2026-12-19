package main

import (
	"context"
	"crypto/sha256"
	"database/sql"
	"embed"
	"encoding/json"
	"errors"
	"flag"
	"fmt"
	"io"
	"io/fs"
	"log"
	_ "modernc.org/sqlite"
	"net"
	"net/http"
	"os"
	"path/filepath"
	"strings"
	"time"
)

//go:embed web/* banks/*.json canvas/* LICENSE fonts/OFL.txt
var bundle embed.FS

type store struct{ *sql.DB }

func openStore(file string) (store, error) {
	db, err := sql.Open("sqlite", file)
	s := store{db}
	if err != nil {
		return s, err
	}
	db.SetMaxOpenConns(1)
	_, err = db.Exec(`PRAGMA busy_timeout=5000;
 CREATE TABLE IF NOT EXISTS banks(id TEXT PRIMARY KEY,title TEXT,n INTEGER,body BLOB,state TEXT DEFAULT '{}');
 CREATE TABLE IF NOT EXISTS preference(k TEXT PRIMARY KEY, v TEXT);
 CREATE TABLE IF NOT EXISTS assets(name TEXT PRIMARY KEY,body BLOB);`)
	if err != nil {
		return s, err
	}
	files, _ := fs.Glob(bundle, "banks/*.json")
	defaults := map[string]map[string]Question{}
	for _, file := range files {
		data, _ := bundle.ReadFile(file)
		b, _, err := decode(data)
		if err != nil {
			return s, err
		}
		defaults[b.ID] = map[string]Question{}
		for _, q := range b.Questions {
			defaults[b.ID][q.ID] = q
		}
		_, err = db.Exec("INSERT OR IGNORE INTO banks(id,title,n,body) VALUES (?,?,?,?)", b.ID, b.Title, len(b.Questions), data)
		if err != nil {
			return s, err
		}
	}
	return s, s.migrateRatings(defaults)
}
func (s store) install(data []byte) (Bank, error) {
	b, assets, err := decode(data)
	if err != nil {
		return b, err
	}
	return s.saveBank(b, assets, nil)
}
func (s store) saveBank(b Bank, assets Assets, option *bankOption) (Bank, error) {
	raw, err := json.Marshal(b)
	if err != nil {
		return b, err
	}
	tx, err := s.Begin()
	if err != nil {
		return b, err
	}
	defer tx.Rollback()
	if option != nil {
		var old []byte
		err = tx.QueryRow("SELECT body FROM banks WHERE id=?", b.ID).Scan(&old)
		if err != nil && err != sql.ErrNoRows {
			return b, err
		}
		if (option.Status == "new" && err != sql.ErrNoRows) || (option.Status != "new" && (err != nil || sha256.Sum256(old) != option.prior)) {
			return b, errors.New("本地题库已变化，请重新加载链接")
		}
	}
	keepRun := option != nil && option.Status == "same"
	_, err = tx.Exec(`INSERT INTO banks(id,title,n,body) VALUES (?,?,?,?) ON CONFLICT(id) DO UPDATE SET title=excluded.title,n=excluded.n,body=excluded.body,state=CASE WHEN ? THEN banks.state ELSE json_remove(banks.state,'$.run','$.history') END`, b.ID, b.Title, len(b.Questions), raw, keepRun)
	if err != nil {
		return b, err
	}
	if b.ID == personal {
		if _, err = tx.Exec("DELETE FROM assets"); err != nil {
			return b, err
		}
		for k, v := range assets {
			if _, err = tx.Exec("INSERT INTO assets VALUES(?,?)", k, v); err != nil {
				return b, err
			}
		}
	}
	if _, err = tx.Exec("INSERT OR REPLACE INTO preference VALUES('current',?)", b.ID); err != nil {
		return b, err
	}
	return b, tx.Commit()
}

func (s store) router(host string) http.Handler {
	mux := http.NewServeMux()
	s.profileRoutes(mux)
	s.remoteRoutes(mux, downloadBank)
	mux.HandleFunc("POST /pdf/{id}", s.pdfHandler)
	mux.HandleFunc("GET /font-license", func(w http.ResponseWriter, r *http.Request) {
		data, _ := bundle.ReadFile("fonts/OFL.txt")
		w.Header().Set("Content-Type", "text/plain; charset=utf-8")
		w.Write(data)
	})
	dir, _ := fs.Sub(bundle, "web")
	mux.Handle("GET /", http.FileServer(http.FS(dir)))
	mux.HandleFunc("GET /banks", func(w http.ResponseWriter, r *http.Request) {
		rows, err := s.Query("SELECT id,title,n FROM banks ORDER BY id=(SELECT v FROM preference WHERE k='current') DESC,rowid")
		if err != nil {
			http.Error(w, err.Error(), 500)
			return
		}
		defer rows.Close()
		var list []any
		for rows.Next() {
			var id, title string
			var n int
			if err = rows.Scan(&id, &title, &n); err != nil {
				http.Error(w, err.Error(), 500)
				return
			}
			list = append(list, map[string]any{"id": id, "title": title, "n": n})
		}
		w.Header().Set("Content-Type", "application/json")
		json.NewEncoder(w).Encode(list)
	})
	for route, query := range map[string]string{"GET /bank/{id}": "SELECT body FROM banks WHERE id=?", "GET /state/{id}": "SELECT state FROM banks WHERE id=?", "GET /img/{id...}": "SELECT body FROM assets WHERE name=?"} {
		mux.HandleFunc(route, func(w http.ResponseWriter, r *http.Request) {
			var buf []byte
			if err := s.QueryRow(query, r.PathValue("id")).Scan(&buf); err != nil {
				http.NotFound(w, r)
				return
			}
			typ := "application/json"
			if route == "GET /img/{id...}" {
				typ = http.DetectContentType(buf)
				if typ != "image/png" && typ != "image/jpeg" {
					http.NotFound(w, r)
					return
				}
			}
			w.Header().Set("Content-Type", typ)
			w.Write(buf)
		})
	}
	mux.HandleFunc("POST /select/{id}", func(w http.ResponseWriter, r *http.Request) {
		if _, err := s.Exec("INSERT OR REPLACE INTO preference SELECT 'current',id FROM banks WHERE id=?", r.PathValue("id")); err != nil {
			http.Error(w, err.Error(), 500)
		}
	})
	mux.HandleFunc("POST /state/{id}", func(w http.ResponseWriter, r *http.Request) {
		raw, err := io.ReadAll(http.MaxBytesReader(w, r.Body, 8<<20))
		var state map[string]any
		if err != nil || json.Unmarshal(raw, &state) != nil || state == nil {
			http.Error(w, "无效进度或超出 8 MiB", 400)
			return
		}
		if _, err = s.Exec("UPDATE banks SET state=? WHERE id=?", string(raw), r.PathValue("id")); err != nil {
			http.Error(w, err.Error(), 500)
		}
	})
	mux.HandleFunc("POST /import", func(w http.ResponseWriter, r *http.Request) {
		data, err := io.ReadAll(http.MaxBytesReader(w, r.Body, 64<<20))
		if err != nil {
			http.Error(w, err.Error(), 400)
			return
		}
		b, err := s.install(data)
		if err != nil {
			http.Error(w, err.Error(), 400)
			return
		}
		fmt.Fprint(w, b.ID)
	})
	mux.HandleFunc("GET /export/{id}/{target}", func(w http.ResponseWriter, r *http.Request) {
		id, target := r.PathValue("id"), r.PathValue("target")
		data, err := s.export(id, target)
		if err != nil {
			http.Error(w, err.Error(), 400)
			return
		}
		w.Header().Set("Content-Disposition", "attachment; filename="+id+"-"+target+".zip")
		w.Header().Set("Content-Type", "application/zip")
		w.Write(data)
	})
	return http.HandlerFunc(func(w http.ResponseWriter, r *http.Request) {
		if r.Host != host || (r.Method == "POST" && r.Header.Get("X-Quiz") != "1") {
			http.Error(w, "拒绝跨站访问", 403)
			return
		}
		w.Header().Set("Content-Security-Policy", "default-src 'self'; style-src 'self' 'unsafe-inline'; frame-ancestors 'none'; object-src 'none'; base-uri 'none'")
		w.Header().Set("X-Content-Type-Options", "nosniff")
		w.Header().Set("Cache-Control", "no-store")
		mux.ServeHTTP(w, r)
	})
}
func main() {
	root, err := os.UserConfigDir()
	if err != nil {
		log.Fatal(err)
	}
	file := flag.String("db", filepath.Join(root, "go-quiz", "quiz.db"), "SQLite path")
	port := flag.Int("port", 0, "local port")
	serve := flag.Bool("serve", false, "only run local server")
	imp := flag.String("import", "", "bank JSON, ZIP or public GitHub/Gitee URL")
	mirror := flag.String("mirror", "", "GitHub HTTPS mirror prefix")
	choose := flag.String("bank-id", "", "select a bank from a repository URL")
	id := flag.String("export", "", "export one bank by id")
	out := flag.String("out", "dist", "output folder")
	licensed := flag.Bool("licensed", false, "confirm separate permission to package ERRRC data (CLI export only)")
	flag.Parse()
	if err = os.MkdirAll(filepath.Dir(*file), 0700); err != nil {
		log.Fatal(err)
	}
	s, err := openStore(*file)
	if err != nil {
		log.Fatal(err)
	}
	defer s.Close()
	if *imp != "" {
		if strings.Contains(*imp, "://") || strings.HasPrefix(*imp, "github.com/") || strings.HasPrefix(*imp, "gitee.com/") {
			results, err := s.importLink(context.Background(), *imp, *mirror, *choose)
			if err != nil {
				log.Fatal(err)
			}
			failed := false
			for _, v := range results {
				if v.Error != "" {
					failed = true
					fmt.Fprintln(os.Stderr, v.ID, v.Error)
				} else {
					fmt.Println(v.ID, v.Count)
				}
			}
			if failed {
				log.Fatal("部分题库未导入")
			}
		} else {
			var b Bank
			data, err := os.ReadFile(*imp)
			if err == nil {
				b, err = s.install(data)
			}
			if err != nil {
				log.Fatal(err)
			}
			fmt.Println(b.ID, len(b.Questions))
		}
		if *id == "" && !*serve {
			return
		}
	}
	if *id != "" {
		targets := []string{"bilibili", "douyin"}
		if *id == personal {
			targets = append([]string{"bank"}, targets...)
		}
		for _, target := range targets {
			data, err := s.buildPackage(*id, target, *licensed)
			if err != nil {
				log.Fatal(err)
			}
			dir := filepath.Join(*out, *id)
			if err = os.MkdirAll(dir, 0755); err != nil {
				log.Fatal(err)
			}
			name := filepath.Join(dir, target+".zip")
			if err = os.WriteFile(name, data, 0644); err != nil {
				log.Fatal(err)
			}
			fmt.Println(name)
		}
		return
	}
	l, err := net.Listen("tcp", fmt.Sprintf("127.0.0.1:%d", *port))
	if err != nil {
		log.Fatal(err)
	}
	host := l.Addr().String()
	srv := &http.Server{Handler: s.router(host), ReadHeaderTimeout: 5 * time.Second}
	run := func() {
		if err := srv.Serve(l); err != nil && !errors.Is(err, http.ErrServerClosed) {
			log.Fatal(err)
		}
	}
	url := "http://" + host + "/"
	log.Print(url)
	if *serve {
		run()
		return
	}
	go run()
	defer srv.Close()
	desktop(url + "?desktop=1")
}
