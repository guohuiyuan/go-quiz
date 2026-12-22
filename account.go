package main

import (
	"crypto/aes"
	"crypto/cipher"
	"crypto/rand"
	"crypto/subtle"
	"database/sql"
	"encoding/json"
	"errors"
	"net/http"
	"strings"
	"sync"
	"time"
	"unicode/utf8"

	"golang.org/x/crypto/argon2"
)

// Only the encrypted record is persistent. A new login invalidates the previous
// browser session. Neither the password nor a reusable decryption key is stored.
type quarkLogin struct {
	db       store
	mu       sync.Mutex
	token    string
	key      []byte
	failures int
	retry    time.Time
}

type localRecord struct {
	user         string
	salt, sealed []byte
}

func (a *quarkLogin) record() (localRecord, error) {
	var rec localRecord
	err := a.db.QueryRow("SELECT name,salt,sealed FROM local_account WHERE id=1").Scan(&rec.user, &rec.salt, &rec.sealed)
	return rec, err
}

func accountCipher(key []byte) (cipher.AEAD, error) {
	block, err := aes.NewCipher(key)
	if err != nil {
		return nil, err
	}
	return cipher.NewGCMWithRandomNonce(block)
}

func (rec localRecord) open(key []byte) ([]byte, error) {
	c, err := accountCipher(key)
	if err != nil {
		return nil, err
	}
	return c.Open(nil, nil, rec.sealed, []byte(rec.user))
}

func (a *quarkLogin) save(rec localRecord, key, secret, previousSalt []byte) error {
	c, err := accountCipher(key)
	if err != nil {
		return err
	}
	blob := c.Seal(nil, nil, secret, []byte(rec.user))
	if previousSalt == nil {
		_, err = a.db.Exec("INSERT INTO local_account(id,name,salt,sealed) VALUES(1,?,?,?)", rec.user, rec.salt, blob)
		return err
	}
	result, err := a.db.Exec("UPDATE local_account SET salt=?,sealed=? WHERE id=1 AND salt=?", rec.salt, blob, previousSalt)
	if err != nil {
		return err
	}
	n, err := result.RowsAffected()
	if err != nil || n != 1 {
		return errors.New("本机账号已更改")
	}
	return nil
}

func accountKey(password string, salt []byte) []byte {
	return argon2.IDKey([]byte(password), salt, 2, 32*1024, 1, 32)
}

func localSession(r *http.Request) *http.Cookie {
	// Separate simultaneous loopback services running on different ports.
	return &http.Cookie{Name: "quiz_local_" + strings.ReplaceAll(r.Host, ":", "_"), Path: "/", HttpOnly: true, SameSite: http.SameSiteStrictMode, Secure: r.TLS != nil}
}
func (a *quarkLogin) session(r *http.Request) string {
	c, err := r.Cookie(localSession(r).Name)
	if err != nil {
		return ""
	}
	return c.Value
}
func (a *quarkLogin) matches(r *http.Request) bool {
	return a.token != "" && subtle.ConstantTimeCompare([]byte(a.token), []byte(a.session(r))) == 1
}
func (a *quarkLogin) authenticated(r *http.Request) bool {
	a.mu.Lock()
	defer a.mu.Unlock()
	return a.matches(r)
}
func (a *quarkLogin) lock() {
	clear(a.key)
	a.key = nil
	a.token = ""
}
func (a *quarkLogin) lookup(r *http.Request) string {
	a.mu.Lock()
	defer a.mu.Unlock()
	if !a.matches(r) {
		return ""
	}
	rec, err := a.record()
	if err != nil {
		return ""
	}
	secret, err := rec.open(a.key)
	if err != nil {
		return ""
	}
	defer clear(secret)
	return string(secret)
}

func loginRequired(w http.ResponseWriter) {
	http.Error(w, "请先登录知晴本机账号", http.StatusUnauthorized)
}
func accountError(w http.ResponseWriter) {
	http.Error(w, "无法读写本机账号，请检查数据库", http.StatusInternalServerError)
}

func (a *quarkLogin) accountRoutes(m *http.ServeMux) {
	m.HandleFunc("GET /account/status", func(w http.ResponseWriter, r *http.Request) {
		a.mu.Lock()
		defer a.mu.Unlock()
		rec, err := a.record()
		if errors.Is(err, sql.ErrNoRows) {
			writeJSON(w, map[string]bool{"configured": false})
			return
		}
		if err != nil {
			accountError(w)
			return
		}
		if !a.matches(r) {
			writeJSON(w, map[string]bool{"configured": true})
			return
		}
		secret, err := rec.open(a.key)
		if err != nil {
			a.lock()
			loginRequired(w)
			return
		}
		defer clear(secret)
		writeJSON(w, map[string]any{"configured": true, "signedIn": true, "user": rec.user, "connected": len(secret) > 0})
	})
	m.HandleFunc("POST /account/logout", func(w http.ResponseWriter, r *http.Request) {
		a.mu.Lock()
		defer a.mu.Unlock()
		if !a.matches(r) {
			loginRequired(w)
			return
		}
		a.lock()
		c := localSession(r)
		c.MaxAge = -1
		http.SetCookie(w, c)
		writeJSON(w, true)
	})
	for _, op := range []string{"setup", "login", "password", "reveal"} {
		m.HandleFunc("POST /account/"+op, func(w http.ResponseWriter, r *http.Request) {
			a.verify(w, r, op)
		})
	}
}

func (a *quarkLogin) verify(w http.ResponseWriter, r *http.Request, op string) {
	var in struct{ User, Password, NewPassword string }
	if json.NewDecoder(http.MaxBytesReader(w, r.Body, 4096)).Decode(&in) != nil {
		http.Error(w, "账号信息无效", 400)
		return
	}
	in.User = strings.TrimSpace(in.User)
	a.mu.Lock()
	defer a.mu.Unlock()
	if (op == "reveal" || op == "password") && !a.matches(r) {
		loginRequired(w)
		return
	}
	if time.Now().Before(a.retry) {
		http.Error(w, "尝试过于频繁，请稍后再试", http.StatusTooManyRequests)
		return
	}
	rec, err := a.record()
	if err != nil && !errors.Is(err, sql.ErrNoRows) {
		accountError(w)
		return
	}
	if (op == "setup") != errors.Is(err, sql.ErrNoRows) {
		http.Error(w, "本机账号状态已变化，请重新打开登录页", http.StatusConflict)
		return
	}
	var secret, previousSalt []byte
	var key []byte
	if op == "setup" {
		if in.User == "" || utf8.RuneCountInString(in.User) > 40 || strings.ContainsAny(in.User, "\r\n\x00") {
			http.Error(w, "用户名需要 1 至 40 个字符", 400)
			return
		}
		rec.user = in.User
		in.NewPassword = in.Password
	} else {
		key = accountKey(in.Password, rec.salt)
		defer clear(key)
		secret, err = rec.open(key)
		defer clear(secret)
		if err != nil || (op == "login" && rec.user != in.User) {
			a.failures++
			a.retry = time.Now().Add(min(time.Minute, time.Second<<min(a.failures-1, 6)))
			http.Error(w, "账号或密码错误", http.StatusUnauthorized)
			return
		}
		previousSalt = rec.salt
	}
	a.failures = 0
	a.retry = time.Time{}
	if op == "reveal" {
		if len(secret) == 0 {
			http.Error(w, "尚未登录夸克", http.StatusConflict)
			return
		}
		writeJSON(w, map[string]string{"cookie": string(secret)})
		return
	}
	if op == "setup" || op == "password" {
		if n := utf8.RuneCountInString(strings.TrimSpace(in.NewPassword)); n < 8 || n > 128 {
			http.Error(w, "密码需要 8 至 128 个字符", 400)
			return
		}
		rec.salt = make([]byte, 16)
		if _, err = rand.Read(rec.salt); err != nil {
			accountError(w)
			return
		}
		key = accountKey(in.NewPassword, rec.salt)
		defer clear(key)
		if a.save(rec, key, secret, previousSalt) != nil {
			accountError(w)
			return
		}
	}
	a.lock()
	a.key = append([]byte(nil), key...)
	a.token = rand.Text()
	c := localSession(r)
	c.Value = a.token
	http.SetCookie(w, c)
	writeJSON(w, true)
}

// Check the session again after potentially slow QR or cookie verification.
func (a *quarkLogin) finishLogin(w http.ResponseWriter, r *http.Request, cookie string) {
	a.mu.Lock()
	defer a.mu.Unlock()
	if !a.matches(r) {
		loginRequired(w)
		return
	}
	rec, err := a.record()
	if err != nil {
		accountError(w)
		return
	}
	old, err := rec.open(a.key)
	if err != nil {
		a.lock()
		loginRequired(w)
		return
	}
	clear(old)
	if a.save(rec, a.key, []byte(cookie), rec.salt) != nil {
		accountError(w)
		return
	}
	writeJSON(w, map[string]bool{"connected": cookie != ""})
}
