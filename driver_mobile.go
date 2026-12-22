//go:build ios || android

package main

import (
	_ "github.com/mattn/go-sqlite3"
	"log"
	"net"
	"net/http"
	"path/filepath"
	"sync"
	"time"
)

const sqlDriver = "sqlite3"

var mobileStart sync.Once
var mobileOrigin string

// The app process owns the loopback service across Activity recreation.
func startMobile(dir string) string {
	mobileStart.Do(func() {
		s, err := openStore(filepath.Join(dir, "quiz.db"))
		if err != nil {
			log.Print(err)
			return
		}
		if err = s.seed(); err != nil {
			log.Print(err)
			closeAndLog(s)
			return
		}
		l, err := net.Listen("tcp", "127.0.0.1:0")
		if err != nil {
			log.Print(err)
			closeAndLog(s)
			return
		}
		host := l.Addr().String()
		androidUpdateDir = filepath.Join(dir, "updates")
		mobileOrigin = "http://" + host + "/"
		srv := &http.Server{Handler: s.router(host), ReadHeaderTimeout: 5 * time.Second}
		go func() { defer closeAndLog(s); log.Print(srv.Serve(l)) }()
	})
	return mobileOrigin
}
