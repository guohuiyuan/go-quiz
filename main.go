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
	"net"
	"net/http"
	"os"
	"path/filepath"
	"strings"
	"time"
)

//go:embed minitool/* web/* canvas/* LICENSE fonts/OFL.txt
var bundle embed.FS

type store struct{ *sql.DB }

func openStore(file string) (store, error) {
	db, err := sql.Open(sqlDriver, file)
	s := store{db}
	if err != nil {
		return s, err
	}
	db.SetMaxOpenConns(1)
	_, err = db.Exec(`PRAGMA busy_timeout=5000;
 CREATE TABLE IF NOT EXISTS banks(id TEXT PRIMARY KEY,title TEXT,n INTEGER,body BLOB,state TEXT DEFAULT '{}');
 CREATE TABLE IF NOT EXISTS local_account(id INTEGER PRIMARY KEY CHECK(id=1),name TEXT NOT NULL,salt BLOB NOT NULL,sealed BLOB NOT NULL);
 CREATE TABLE IF NOT EXISTS preference(k TEXT PRIMARY KEY, v TEXT);
 CREATE TABLE IF NOT EXISTS assets(name TEXT PRIMARY KEY,body BLOB);`)
	if err != nil {
		return store{}, errors.Join(err, s.Close())
	}
	if err = s.migrateRatings(nil); err != nil {
		return store{}, errors.Join(err, s.Close())
	}
	return s, nil
}

// Match retired factory ID/title pairs only. Keep their rows and progress in SQLite.
func retired(id, title string) bool {
	switch fmt.Sprintf("%x", sha256.Sum256([]byte(id+"\x00"+title))) {
	case "e52f8d6c0088a400ff3f36a7748edc5efb1e2f16a6593af1c7a9bfea0a962564", "e90ea9cf7a538197a5c0848e61660f0154ae75a949806c6c55b6715259fea3c6":
		return true
	}
	return false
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
	defer rollback(tx)
	if option != nil {
		var old []byte
		err = tx.QueryRow("SELECT body FROM banks WHERE id=?", b.ID).Scan(&old)
		if err != nil && err != sql.ErrNoRows {
			return b, err
		}
		isNew := option.Status == "new" || option.Status == "builtin"
		if (isNew && err != sql.ErrNoRows) || (!isNew && (err != nil || sha256.Sum256(old) != option.prior)) {
			return b, errors.New("本地题库已变化，请重新加载链接")
		}
	}
	keepRun := option != nil && option.Status == "same"
	_, err = tx.Exec(`INSERT INTO banks(id,title,n,body) VALUES (?,?,?,?) ON CONFLICT(id) DO UPDATE SET title=excluded.title,n=excluded.n,body=excluded.body,state=CASE WHEN ? THEN banks.state ELSE json_remove(banks.state,'$.run','$.history') END`, b.ID, b.Title, len(b.Questions), raw, keepRun)
	if err != nil {
		return b, err
	}
	if b.ID == personal {
		_, err = tx.Exec("DELETE FROM assets WHERE name GLOB '题目图/*' OR name GLOB '公式图/*'")
	} else {
		_, err = tx.Exec("DELETE FROM assets WHERE name GLOB ?", b.ID+"/*")
	}
	if err != nil {
		return b, err
	}
	for k, v := range assets {
		if _, err = tx.Exec("INSERT INTO assets VALUES(?,?)", assetKey(b.ID, k), v); err != nil {
			return b, err
		}
	}
	selectBank := "INSERT OR REPLACE INTO preference VALUES('current',?)"
	if option != nil && option.Status == "builtin" {
		selectBank = "INSERT OR IGNORE INTO preference VALUES('current',?)"
	}
	if _, err = tx.Exec(selectBank, b.ID); err != nil {
		return b, err
	}
	return b, tx.Commit()
}

func (s store) router(host string) http.Handler {
	return s.webRouter(host, strings.HasPrefix(host, "127.0.0.1:") || host == "localhost")
}

func (s store) webRouter(host string, local bool) http.Handler {
	mux := http.NewServeMux()
	s.profileRoutes(mux)
	s.excelRoutes(mux)
	var drive *quarkLogin
	if local {
		drive = &quarkLogin{db: s}
		drive.routes(mux)
		s.updateRoutes(mux, newUpdater(platformTarget()))
		s.learningRoutes(mux)
		s.syncRoutes(mux)
	}
	s.remoteRoutes(mux, downloadBank, drive)
	mux.HandleFunc("POST /packages", s.packagesHandler)
	mux.HandleFunc("POST /pdf/{id}", s.pdfHandler)
	mux.HandleFunc("GET /font-license", func(w http.ResponseWriter, r *http.Request) {
		data, _ := bundle.ReadFile("fonts/OFL.txt")
		w.Header().Set("Content-Type", "text/plain; charset=utf-8")
		writeBytes(w, data)
	})
	dir, _ := fs.Sub(bundle, "web")
	mux.Handle("GET /", http.FileServer(http.FS(dir)))
	mux.HandleFunc("GET /audio/{id}/{file}", s.audioHandler)
	mux.HandleFunc("GET /shelf", s.shelf)
	mux.HandleFunc("GET /banks", func(w http.ResponseWriter, r *http.Request) {
		// Older installations stored one row per paper occurrence. Keep their positional history intact.
		rows, err := s.Query(`SELECT id,title,
        CASE WHEN id=? AND instr(body,'"paperIndex":')=0 THEN
          (SELECT count(DISTINCT json_extract(value,'$.id')) FROM json_each(CAST(body AS TEXT),'$.questions'))
        ELSE n END
        FROM banks ORDER BY id=(SELECT v FROM preference WHERE k='current') DESC,rowid`, personal)
		if err != nil {
			http.Error(w, err.Error(), 500)
			return
		}
		defer closeAndLog(rows)
		list := []any{}
		for rows.Next() {
			var id, title string
			var n int
			if err = rows.Scan(&id, &title, &n); err != nil {
				http.Error(w, err.Error(), 500)
				return
			}
			if retired(id, title) {
				continue
			}
			list = append(list, map[string]any{"id": id, "title": title, "n": n})
		}
		if err := rows.Err(); err != nil {
			http.Error(w, err.Error(), http.StatusInternalServerError)
			return
		}
		writeJSON(w, list)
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
				w.Header().Set("Cache-Control", "no-store")
				typ = http.DetectContentType(buf)
				if typ != "image/png" && typ != "image/jpeg" {
					http.NotFound(w, r)
					return
				}
			}
			w.Header().Set("Content-Type", typ)
			writeBytes(w, buf)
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
	mux.HandleFunc("POST /preview", func(w http.ResponseWriter, r *http.Request) {
		data, err := io.ReadAll(http.MaxBytesReader(w, r.Body, 64<<20))
		if err != nil {
			http.Error(w, err.Error(), 400)
			return
		}
		b, _, err := decode(data)
		if err != nil {
			http.Error(w, err.Error(), 400)
			return
		}
		papers := map[string]bool{}
		for _, part := range b.PaperIndex {
			papers[part.Paper] = true
		}
		ids := map[string]bool{}
		n := 0
		for _, q := range b.Questions {
			if q.Paper != "" {
				papers[q.Paper] = true
			}
			ids[q.ID] = true
			if len(q.Audio) > 0 {
				n++
			}
		}
		writeJSON(w, map[string]any{"id": b.ID, "title": b.Title, "questions": len(ids), "papers": len(papers), "listening": n})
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
		writeBytes(w, []byte(b.ID))
	})
	mux.HandleFunc("GET /export/{id}/{target}", func(w http.ResponseWriter, r *http.Request) {
		id, target := r.PathValue("id"), r.PathValue("target")
		if target == "json" && id != personal && slug.MatchString(id) {
			b, err := s.exportBank(id)
			names, mediaErr := mediaNames(b)
			if err != nil || mediaErr != nil || len(names) > 0 {
				http.Error(w, "含媒体题库请导出 ZIP", 400)
				return
			}
			w.Header().Set("Content-Disposition", "attachment; filename="+id+".json")
			writeJSON(w, b)
			return
		}
		data, err := s.export(id, target)
		if err != nil {
			http.Error(w, err.Error(), 400)
			return
		}
		filename := id + "-" + target
		if target == "bank" {
			filename = id
		}
		w.Header().Set("Content-Disposition", "attachment; filename="+filename+".zip")
		w.Header().Set("Content-Type", "application/zip")
		writeBytes(w, data)
	})
	return http.HandlerFunc(func(w http.ResponseWriter, r *http.Request) {
		origin := r.Header.Get("Origin")
		if r.Host != host || (r.Method == "POST" && (r.Header.Get("X-Quiz") != "1" || (local && origin != "" && origin != "http://"+host))) {
			http.Error(w, "拒绝跨站访问", http.StatusForbidden)
			return
		}
		w.Header().Set("Content-Security-Policy", "default-src 'self'; img-src 'self' data:; connect-src 'self' https: http://127.0.0.1:* http://localhost:*; style-src 'self' 'unsafe-inline'; frame-ancestors 'none'; object-src 'none'; base-uri 'none'")
		w.Header().Set("X-Content-Type-Options", "nosniff")
		w.Header().Set("Cache-Control", "no-store")
		mux.ServeHTTP(w, r)
	})
}

var reportListeningTemplate = func(string, error) {}

func main() {
	root, err := os.UserConfigDir()
	if err != nil {
		log.Fatal(err)
	}
	file := flag.String("db", filepath.Join(root, "go-quiz", "quiz.db"), "SQLite path")
	port := flag.Int("port", 0, "local port")
	serve := flag.Bool("serve", false, "only run local server")
	imp := flag.String("import", "", "bank JSON, ZIP, ESQ, XLSX or public GitHub/Gitee URL")
	mirror := flag.String("mirror", "", "GitHub HTTPS mirror prefix")
	choose := flag.String("bank-id", "", "select a bank from a repository URL")
	plan := flag.String("plan", "", "JSON mapping platforms to bank IDs for local packaging")
	id := flag.String("export", "", "export one bank by id")
	out := flag.String("out", "dist", "output folder")
	licensed := flag.Bool("licensed", false, "confirm separate permission to package ERRRC data (CLI export only)")
	publicHost := flag.String("public-host", "", "server only: bind all interfaces and require this exact Host header")
	version := flag.Bool("version", false, "print the application version")
	flag.Parse()
	if *version {
		fmt.Println("go-quiz v" + AppVersion)
		return
	}
	nativeDesktop = !*serve
	if flag.NArg() > 0 && isRecording(flag.Arg(0)) {
		filename, err := listeningTemplate(flag.Args())
		reportListeningTemplate(filename, err)
		if err != nil {
			log.Fatal(err)
		}
		fmt.Println(filename)
		return
	}
	if *publicHost != "" && (!*serve || *port == 0 || strings.ContainsAny(*publicHost, "/ \\?#")) {
		log.Fatal("-public-host requires -serve, -port and a valid host[:port]")
	}
	if err = os.MkdirAll(filepath.Dir(*file), 0700); err != nil {
		log.Fatal(err)
	}
	s, err := openStore(*file)
	if err != nil {
		log.Fatal(err)
	}
	defer closeAndLog(s)
	if *imp == "" {
		if err = s.seed(); err != nil {
			log.Fatal(err)
		}
	}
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
			if err == nil && strings.EqualFold(filepath.Ext(*imp), ".xlsx") {
				b, err = s.installExcel(*imp, data)
			} else if err == nil {
				b, err = s.install(data)
			}
			if err != nil {
				log.Fatal(err)
			}
			fmt.Println(b.ID, len(b.Questions))
		}
		if *id == "" && *plan == "" && !*serve {
			return
		}
	}
	if *plan != "" {
		if *id != "" {
			log.Fatal("请分别使用 -plan 和 -export")
		}
		file, err := os.Open(*plan)
		if err != nil {
			log.Fatal(err)
		}
		jobs, err := readJobs(file)
		if closeErr := file.Close(); closeErr != nil {
			log.Fatal(closeErr)
		}
		if err != nil {
			log.Fatal(err)
		}
		err = s.buildJobs(jobs, func(path string, data []byte) error {
			name := filepath.Join(*out, filepath.FromSlash(path))
			if err := os.MkdirAll(filepath.Dir(name), 0755); err != nil {
				return err
			}
			fmt.Println(name)
			return os.WriteFile(name, data, 0644)
		})
		if err != nil {
			log.Fatal(err)
		}
		return
	}
	if *id != "" {
		targets := []string{"bilibili", "douyin"}
		if *id == personal {
			targets = append([]string{"bank"}, targets...)
		} else if b, err := s.exportBank(*id); err == nil {
			for _, q := range b.Questions {
				if len(q.Audio) > 0 {
					targets = []string{"bank", "bilibili"}
					break
				}
			}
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
	addr := "127.0.0.1"
	if *publicHost != "" {
		addr = "0.0.0.0"
	}
	l, err := net.Listen("tcp", fmt.Sprintf("%s:%d", addr, *port))
	if err != nil {
		log.Fatal(err)
	}
	host := l.Addr().String()
	if *publicHost != "" {
		host = *publicHost
	}
	srv := &http.Server{Handler: s.webRouter(host, *publicHost == ""), ReadHeaderTimeout: 5 * time.Second}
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
	defer closeAndLog(srv)
	desktop(url + "?desktop=1")
}
