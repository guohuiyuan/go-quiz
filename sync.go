package main

import (
	"bytes"
	"context"
	"crypto/aes"
	"crypto/cipher"
	"crypto/rand"
	"crypto/sha256"
	"encoding/base64"
	"encoding/json"
	"errors"
	"fmt"
	"io"
	"net"
	"net/http"
	"net/netip"
	"strings"
	"sync"
	"time"
)

// A temporary listener exchanges changes to one bank. It never serves the application or SQLite.
type studyChange struct {
	Time int64           `json:"time"`
	Data json.RawMessage `json:"data"`
}
type studyDelta map[string]studyChange
type exchange struct {
	Bank    string     `json:"bank"`
	Changes studyDelta `json:"changes"`
}

func newer(local, remote studyDelta) studyDelta {
	changes := studyDelta{}
	for k, v := range local {
		if v.Time > remote[k].Time {
			changes[k] = v
		}
	}
	return changes
}
func syncAddresses() []string {
	addresses, _ := net.InterfaceAddrs()
	ips := []string{}
	for _, addr := range addresses {
		p, err := netip.ParsePrefix(addr.String())
		if err == nil && p.Addr().Is4() && p.Addr().IsPrivate() {
			ips = append(ips, p.Addr().String())
		}
	}
	return append(ips, "127.0.0.1")
}

func syncCipher(key []byte) (cipher.AEAD, error) {
	block, err := aes.NewCipher(key)
	if err != nil {
		return nil, err
	}
	return cipher.NewGCMWithRandomNonce(block)
}
func sealChanges(box cipher.AEAD, value exchange, context string) ([]byte, error) {
	raw, err := json.Marshal(value)
	if err != nil {
		return nil, err
	}
	return box.Seal(nil, nil, raw, []byte(context)), nil
}
func openChanges(box cipher.AEAD, body io.Reader, context string) (exchange, error) {
	var item exchange
	encrypted, err := io.ReadAll(io.LimitReader(body, 12<<20))
	if err != nil {
		return item, err
	}
	data, err := box.Open(nil, nil, encrypted, []byte(context))
	if err != nil {
		return item, err
	}
	return item, json.Unmarshal(data, &item)
}

type studyOffer struct {
	code string
	done chan studyDelta
	http *http.Server
}

func newOffer(ip string, snapshot exchange) (*studyOffer, error) {
	secret := make([]byte, 16)
	if _, err := rand.Read(secret); err != nil {
		return nil, err
	}
	box, err := syncCipher(secret)
	if err != nil {
		return nil, err
	}
	listener, err := net.Listen("tcp4", ip+":0")
	if err != nil {
		return nil, err
	}
	offer := &studyOffer{code: listener.Addr().String() + "#" + base64.RawURLEncoding.EncodeToString(secret), done: make(chan studyDelta, 1)}
	var lock sync.Mutex
	var used bool
	mux := http.NewServeMux()
	// Only exchange revision numbers until both sides have proved possession of the code.
	mux.HandleFunc("POST /pair/{step}", func(w http.ResponseWriter, r *http.Request) {
		step := r.PathValue("step")
		lock.Lock()
		defer lock.Unlock()
		if used || (step != "versions" && step != "merge") {
			w.WriteHeader(410)
			return
		}
		request, err := openChanges(box, r.Body, "request:"+step)
		if err != nil {
			w.WriteHeader(403)
			return
		}
		if request.Bank != snapshot.Bank {
			w.WriteHeader(409)
			return
		}
		changes := studyDelta{}
		if step == "versions" {
			for id, c := range snapshot.Changes {
				changes[id] = studyChange{Time: c.Time}
			}
		} else {
			changes = newer(snapshot.Changes, request.Changes)
		}
		result, err := sealChanges(box, exchange{snapshot.Bank, changes}, "response:"+step)
		if err != nil {
			w.WriteHeader(500)
			return
		}
		w.Header().Set("Content-Type", "application/octet-stream")
		if _, err = w.Write(result); err == nil && step == "merge" {
			used = true
			offer.done <- newer(request.Changes, snapshot.Changes)
		}
	})
	offer.http = &http.Server{Handler: mux, ReadTimeout: 12 * time.Second, WriteTimeout: 15 * time.Second, IdleTimeout: 10 * time.Second, MaxHeaderBytes: 8192}
	go func() { _ = offer.http.Serve(listener) }()
	return offer, nil
}

func joinOffer(ctx context.Context, code string, local exchange) (studyDelta, error) {
	addr, token, ok := strings.Cut(strings.TrimSpace(code), "#")
	peer, err := netip.ParseAddrPort(addr)
	if !ok || err != nil || !peer.Addr().Is4() || (!peer.Addr().IsPrivate() && !peer.Addr().IsLoopback()) || peer.Port() < 1024 {
		return nil, errors.New("请使用局域网配对码")
	}
	key, err := base64.RawURLEncoding.DecodeString(token)
	if err != nil || len(key) != 16 {
		return nil, errors.New("配对码无效")
	}
	box, err := syncCipher(key)
	if err != nil {
		return nil, err
	}
	client := &http.Client{Transport: &http.Transport{DisableKeepAlives: true}, Timeout: 18 * time.Second, CheckRedirect: func(*http.Request, []*http.Request) error { return http.ErrUseLastResponse }}
	send := func(step string, payload studyDelta) (studyDelta, error) {
		body, err := sealChanges(box, exchange{local.Bank, payload}, "request:"+step)
		if err != nil {
			return nil, err
		}
		req, err := http.NewRequestWithContext(ctx, http.MethodPost, "http://"+peer.String()+"/pair/"+step, bytes.NewReader(body))
		if err != nil {
			return nil, err
		}
		response, err := client.Do(req)
		if err != nil {
			return nil, errors.New("无法连接，请检查配对码、局域网与防火墙")
		}
		defer closeAndLog(response.Body)
		if response.StatusCode == 409 {
			return nil, errors.New("题库内容或版本不一致，请先在两端导入相同题库")
		}
		if response.StatusCode != 200 {
			return nil, errors.New("配对码无效或已失效")
		}
		item, err := openChanges(box, response.Body, "response:"+step)
		if err != nil || item.Bank != local.Bank {
			return nil, errors.New("学习记录验证失败")
		}
		return item.Changes, nil
	}
	versions, err := send("versions", studyDelta{})
	if err != nil {
		return nil, err
	}
	for id, change := range local.Changes {
		if change.Time <= versions[id].Time {
			change.Data = nil
		}
		local.Changes[id] = change
	}
	return send("merge", local.Changes)
}

func (s store) syncRoutes(mux *http.ServeMux) {
	mux.HandleFunc("GET /pairing", func(w http.ResponseWriter, r *http.Request) { writeJSON(w, syncAddresses()) })
	var mu sync.Mutex
	var active *studyOffer
	stop := func(o *studyOffer) {
		if o != nil {
			_ = o.http.Close()
		}
	}
	mux.HandleFunc("POST /pairing/{id}/{action}", func(w http.ResponseWriter, r *http.Request) {
		var input struct {
			IP, Code string
			Changes  studyDelta
		}
		if err := json.NewDecoder(http.MaxBytesReader(w, r.Body, 12<<20)).Decode(&input); err != nil {
			http.Error(w, "同步内容无效", 400)
			return
		}
		var body []byte
		if err := s.QueryRow("SELECT body FROM banks WHERE id=?", r.PathValue("id")).Scan(&body); err != nil {
			http.Error(w, "请选择当前题库", 400)
			return
		}
		local := exchange{fmt.Sprintf("%x", sha256.Sum256(body)), input.Changes}
		if r.PathValue("action") == "join" {
			changes, err := joinOffer(r.Context(), input.Code, local)
			if err != nil {
				http.Error(w, err.Error(), 400)
				return
			}
			writeJSON(w, changes)
			return
		}
		mu.Lock()
		defer mu.Unlock()
		switch r.PathValue("action") {
		case "create":
			for _, addr := range syncAddresses() {
				if addr != input.IP {
					continue
				}
				o, err := newOffer(addr, local)
				if err != nil {
					http.Error(w, "无法开启配对", 400)
					return
				}
				stop(active)
				active = o
				time.AfterFunc(3*time.Minute, func() {
					mu.Lock()
					defer mu.Unlock()
					if active == o {
						stop(o)
						active = nil
					}
				})
				writeJSON(w, o.code)
				return
			}
			http.Error(w, "请选择可用的局域网地址", 400)
		case "poll", "stop":
			if active == nil || active.code != input.Code {
				http.Error(w, "配对已结束", http.StatusGone)
				return
			}
			if r.PathValue("action") == "poll" {
				select {
				case delta := <-active.done:
					writeJSON(w, delta)
				default:
					writeJSON(w, nil)
					return
				}
			}
			stop(active)
			active = nil
		default:
			w.WriteHeader(404)
		}
	})
}
