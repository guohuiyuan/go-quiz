package main

import (
	"context"
	"crypto/rand"
	"encoding/base64"
	"encoding/json"
	"errors"
	"io"
	"net/http"
	"net/http/cookiejar"
	"net/url"
	"strings"
	"sync"
	"time"

	"github.com/google/uuid"
	"github.com/skip2/go-qrcode"
)

type qrReply struct {
	Status int `json:"status"`
	Data   struct {
		Members struct {
			Token  string `json:"token"`
			Ticket string `json:"service_ticket"`
		} `json:"members"`
	} `json:"data"`
}

func quarkGET(ctx context.Context, c *http.Client, address string, out any) error {
	req, err := http.NewRequestWithContext(ctx, "GET", address, nil)
	if err != nil {
		return err
	}
	req.Header.Set("Referer", "https://pan.quark.cn/")
	req.Header.Set("User-Agent", "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/146.0.0.0 Safari/537.36")
	res, err := c.Do(req)
	if err != nil {
		return err
	}
	defer closeAndLog(res.Body)
	if res.StatusCode != 200 {
		return errors.New("夸克请求失败")
	}
	return json.NewDecoder(io.LimitReader(res.Body, 1<<20)).Decode(out)
}
func quarkCAS(ctx context.Context, c *http.Client, token string) (qrReply, error) {
	p := url.Values{"client_id": {"532"}, "v": {"1.2"}, "request_id": {uuid.NewString()}}
	op := "getTokenForQrcodeLogin"
	if token != "" {
		op = "getServiceTicketByQrcodeToken"
		p.Set("token", token)
	}
	var out qrReply
	err := quarkGET(ctx, c, "https://uop.quark.cn/cas/ajax/"+op+"?"+p.Encode(), &out)
	return out, err
}

func ticketCookie(ctx context.Context, c *http.Client, ticket string) (string, error) {
	var account struct{ Success bool }
	err := quarkGET(ctx, c, "https://pan.quark.cn/account/info?lw=scan&st="+url.QueryEscape(ticket), &account)
	if err != nil || !account.Success {
		return "", errors.New("登录未获确认")
	}
	// The drive issues a separate session cookie on the member request.
	endpoint := "https://drive-pc.quark.cn/1/clouddrive/member?pr=ucpro&fr=pc"
	var member struct{ Code int }
	if err = quarkGET(ctx, c, endpoint, &member); err != nil || member.Code != 0 {
		return "", errors.New("登录网盘失败")
	}
	u, _ := url.Parse(endpoint)
	var pairs []string
	for _, v := range c.Jar.Cookies(u) {
		pairs = append(pairs, v.String())
	}
	if len(pairs) == 0 {
		return "", errors.New("未获取登录会话")
	}
	return strings.Join(pairs, "; "), nil
}

func (a *quarkLogin) qrRoutes(m *http.ServeMux) {
	var mu sync.Mutex
	var client *http.Client
	var key, token, owner string
	var expiry time.Time
	m.HandleFunc("POST /quark/qr", func(w http.ResponseWriter, r *http.Request) {
		jar, _ := cookiejar.New(nil)
		c := &http.Client{Jar: jar, Timeout: 15 * time.Second, CheckRedirect: noRedirect}
		reply, err := quarkCAS(r.Context(), c, "")
		if err != nil || reply.Status != 2000000 || reply.Data.Members.Token == "" {
			http.Error(w, "无法获取二维码，请稍后重试或使用 Cookie 登录", http.StatusBadGateway)
			return
		}
		urlText := "https://su.quark.cn/4_eMHBJ?token=" + url.QueryEscape(reply.Data.Members.Token) + "&client_id=532&ssb=weblogin&uc_param_str=&uc_biz_str=S:custom|OPT:SAREA@0|OPT:IMMERSIVE@1|OPT:BACK_BTN_STYLE@0"
		img, err := qrcode.Encode(urlText, qrcode.Medium, 300)
		if err != nil {
			http.Error(w, "二维码生成失败", 500)
			return
		}
		mu.Lock()
		defer mu.Unlock()
		owner = a.session(r)
		client, key, token, expiry = c, rand.Text(), reply.Data.Members.Token, time.Now().Add(4*time.Minute)
		writeJSON(w, map[string]string{"key": key, "png": base64.StdEncoding.EncodeToString(img)})
	})
	m.HandleFunc("POST /quark/poll", func(w http.ResponseWriter, r *http.Request) {
		b, _ := io.ReadAll(io.LimitReader(r.Body, 128))
		mu.Lock()
		defer mu.Unlock()
		if owner != a.session(r) || key == "" || key != string(b) || time.Now().After(expiry) {
			http.Error(w, "二维码已过期，请刷新", http.StatusGone)
			return
		}
		reply, err := quarkCAS(r.Context(), client, token)
		if err != nil {
			http.Error(w, "扫码查询失败，请刷新二维码", http.StatusBadGateway)
			return
		}
		if reply.Status == 50004001 {
			writeJSON(w, map[string]bool{"waiting": true})
			return
		}
		key, token, owner = "", "", ""
		defer func() { client = nil }()
		if reply.Status != 2000000 || reply.Data.Members.Ticket == "" {
			http.Error(w, "扫码已取消或二维码已过期，请刷新", http.StatusGone)
			return
		}
		cookie, err := ticketCookie(r.Context(), client, reply.Data.Members.Ticket)
		if err != nil {
			http.Error(w, err.Error(), 400)
			return
		}
		a.finishLogin(w, r, cookie)
	})
}
