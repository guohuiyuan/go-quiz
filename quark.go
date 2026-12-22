package main

import (
	"context"
	"crypto/rand"
	"encoding/json"
	"errors"
	"io"
	"net/http"
	"net/url"
	"path"
	"regexp"
	"strings"
	"sync"
	"time"

	"github.com/zhangjingwei/kuake_cli/sdk"
)

var errQuarkAuth = errors.New("夸克下载授权已失效，请重新扫码登录")

const quarkFolder = "知晴题库"

var quarkLink = regexp.MustCompile(`^https://pan\.quark\.cn/s/([a-zA-Z0-9_-]{6,64})/?(?:\?[^[:space:]#]*)?(?:#.*)?$`)
var quarkCode = regexp.MustCompile(`^[A-Za-z0-9]{4}$`)

func parseQuark(raw, code string) (string, string, error) {
	raw = strings.TrimSpace(raw)
	m := quarkLink.FindStringSubmatch(raw)
	u, err := url.Parse(raw)
	if err != nil || m == nil || u.Host != "pan.quark.cn" {
		return "", "", errors.New("请填写夸克网盘的 HTTPS 分享链接")
	}
	if code == "" {
		code = u.Query().Get("pwd")
	}
	if code != "" && !quarkCode.MatchString(code) {
		return "", "", errors.New("提取码应为四位字母或数字")
	}
	return m[1], code, nil
}

// A local login is bound to an unguessable, short-lived capability held by one page.
// Never put the drive cookie in SQLite, a URL, an API response or a log message.
type quarkLogin struct {
	sync.Mutex
	token, cookie string
	timer         *time.Timer
}

func (a *quarkLogin) drop(token string) {
	a.Lock()
	defer a.Unlock()
	if a.token == token && token != "" {
		a.timer.Stop()
		a.token = ""
		a.cookie = ""
	}
}
func (a *quarkLogin) lookup(token string) string {
	a.Lock()
	defer a.Unlock()
	if a.token == token && token != "" {
		return a.cookie
	}
	return ""
}
func (a *quarkLogin) routes(m *http.ServeMux) {
	a.qrRoutes(m)
	m.HandleFunc("POST /quark/logout", func(w http.ResponseWriter, r *http.Request) {
		b, _ := io.ReadAll(io.LimitReader(r.Body, 128))
		a.drop(string(b))
	})
	m.HandleFunc("POST /quark/login", func(w http.ResponseWriter, r *http.Request) {
		raw, err := io.ReadAll(http.MaxBytesReader(w, r.Body, 16384))
		cookie := strings.TrimSpace(strings.TrimPrefix(strings.TrimSpace(string(raw)), "Cookie:"))
		if err != nil || !strings.Contains(cookie, "=") || strings.ContainsAny(cookie, "\r\n\x00") {
			http.Error(w, "请粘贴夸克网盘 Cookie", 400)
			return
		}
		ctx, cancel := context.WithTimeout(r.Context(), 30*time.Second)
		defer cancel()
		c := newDrive(ctx, cookie)
		info, err := c.GetUserInfo()
		if err != nil || info == nil || !info.Success {
			http.Error(w, "夸克登录失败，请检查网络和 Cookie 是否有效", 400)
			return
		}
		a.finishLogin(w, cookie)
	})
}
func (a *quarkLogin) finishLogin(w http.ResponseWriter, cookie string) {
	token := rand.Text()
	a.Lock()
	if a.timer != nil {
		a.timer.Stop()
	}
	a.token = token
	a.cookie = cookie
	a.timer = time.AfterFunc(30*time.Minute, func() { a.drop(token) })
	a.Unlock()
	writeJSON(w, map[string]string{"session": token})
}

type quarkTransport struct{ ctx context.Context }

func (t quarkTransport) RoundTrip(req *http.Request) (*http.Response, error) {
	if req.URL.Scheme != "https" || (req.URL.Host != "pan.quark.cn" && req.URL.Host != "drive-pc.quark.cn" && req.URL.Host != "drive-h.quark.cn") {
		return nil, errors.New("非夸克接口")
	}
	return http.DefaultTransport.RoundTrip(req.Clone(t.ctx))
}
func noRedirect(*http.Request, []*http.Request) error { return http.ErrUseLastResponse }
func newDrive(ctx context.Context, cookie string) *sdk.QuarkClient {
	c := sdk.NewQuarkClient(cookie)
	c.Debug = false
	c.HttpClient = &http.Client{Timeout: 30 * time.Second, Transport: quarkTransport{ctx}, CheckRedirect: noRedirect}
	return c
}

type driveAPI interface {
	GetShareStoken(string, string) (map[string]any, error)
	GetShareList(string, string, string, int, int, string, string) (map[string]any, error)
	GetFileInfo(string, ...bool) (*sdk.StandardResponse, error)
	CreateFolder(string, string) (*sdk.StandardResponse, error)
	SaveShareFile(string, string, []string, []string, string, bool) (map[string]any, error)
	GetDownloadURL(string) (string, error)
}
type quarkFile struct {
	Name  string `json:"file_name"`
	ID    string `json:"fid"`
	Token string `json:"share_fid_token"`
	Size  int64  `json:"size"`
	Dir   bool   `json:"dir"`
}

func driveFolder(d driveAPI, parent, name, parentID string) (string, error) {
	r, e := d.GetFileInfo(path.Join("/", parent, name))
	if e != nil || r == nil || !r.Success {
		r, e = d.CreateFolder(name, parentID)
	}
	if e == nil && r != nil && r.Success {
		if id, _ := r.Data["fid"].(string); id != "" && id != "0" {
			return id, nil
		}
	}
	return "", errors.New("无法创建夸克转存目录，请检查空间和同名文件")
}
func transferredID(d driveAPI, file quarkFile, dir string) string {
	r, e := d.GetFileInfo(path.Join(dir, file.Name))
	if e != nil || r == nil || !r.Success {
		return ""
	}
	size, _ := r.Data["size"].(int64)
	if size != file.Size {
		return ""
	}
	id, _ := r.Data["fid"].(string)
	return id
}
func quarkSource(ctx context.Context, d driveAPI, id, code string) (quarkFile, error) {
	var file quarkFile
	auth, e := d.GetShareStoken(id, code)
	token, _ := auth["stoken"].(string)
	if e != nil || token == "" {
		return file, errors.New("无法打开夸克分享，请检查提取码、链接有效期及登录状态")
	}
	data, e := d.GetShareList(id, token, "0", 1, 50, "file_name", "asc")
	if e != nil {
		return file, errors.New("读取夸克文件列表失败，请重新登录或稍后重试")
	}
	var rows []quarkFile
	raw, _ := json.Marshal(data["list"])
	if json.Unmarshal(raw, &rows) != nil || len(rows) != 1 || rows[0].Dir {
		return file, errors.New("请使用单个题库文件的分享链接，暂不支持文件夹或多文件分享")
	}
	file = rows[0]
	ext := strings.ToLower(path.Ext(file.Name))
	if file.ID == "" || strings.ContainsAny(file.Name, "/\\\r\n\x00") || file.Size <= 0 || file.Size > maxRemote || (ext != ".json" && ext != ".zip" && ext != ".esq") {
		return file, errors.New("夸克分享须为 64 MiB 内的 JSON、ZIP 或 ESQ 题库")
	}
	owner, _ := data["share"].(map[string]any)
	if data["is_owner"] == true || data["is_owner"] == float64(1) || owner["is_owner"] == float64(1) || owner["is_owner"] == true {
		return file, nil
	}
	if file.Token == "" {
		return file, errors.New("该分享无法转存")
	}
	root, e := driveFolder(d, "", quarkFolder, "0")
	if e != nil {
		return file, e
	}
	folder, e := driveFolder(d, quarkFolder, id, root)
	if e != nil {
		return file, e
	}
	dir := "/" + quarkFolder + "/" + id
	if saved := transferredID(d, file, dir); saved != "" {
		file.ID = saved
		return file, nil
	}
	if _, e = d.SaveShareFile(id, token, []string{file.ID}, []string{file.Token}, folder, false); e != nil {
		return file, errors.New("夸克转存失败，请检查网盘空间及分享权限")
	}
	for range 15 {
		select {
		case <-ctx.Done():
			return file, ctx.Err()
		case <-time.After(time.Second):
		}
		if saved := transferredID(d, file, dir); saved != "" {
			file.ID = saved
			return file, nil
		}
	}
	return file, errors.New("转存尚未完成，请稍后重新导入")
}

func downloadQuark(ctx context.Context, d driveAPI, cookie, raw, pass string) ([]byte, error) {
	id, code, err := parseQuark(raw, pass)
	if err != nil {
		return nil, err
	}
	file, err := quarkSource(ctx, d, id, code)
	if err != nil {
		return nil, err
	}
	address, err := d.GetDownloadURL(file.ID)
	if err != nil {
		return nil, errors.New("获取夸克下载地址失败，请重新登录后重试")
	}
	req, err := http.NewRequestWithContext(ctx, http.MethodGet, address, nil)
	if err != nil || req.URL.Scheme != "https" || req.URL.User != nil || !strings.HasSuffix(req.URL.Host, ".quark.cn") {
		return nil, errors.New("不支持的夸克下载地址")
	}
	req.Header.Set("Cookie", cookie)
	req.Header.Set("Referer", "https://pan.quark.cn/")
	req.Header.Set("User-Agent", "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/146.0.0.0 Safari/537.36")
	client := http.Client{Timeout: 2 * time.Minute, CheckRedirect: noRedirect}
	resp, err := client.Do(req)
	if err != nil {
		return nil, errors.New("夸克下载中断，请检查网络")
	}
	defer closeAndLog(resp.Body)
	if resp.StatusCode == 401 || resp.StatusCode == 403 {
		return nil, errQuarkAuth
	}
	if resp.StatusCode != 200 {
		return nil, errors.New("夸克暂无法下载此文件，请检查账号权限或稍后重试")
	}
	b, err := io.ReadAll(io.LimitReader(resp.Body, file.Size+1))
	if err != nil || int64(len(b)) != file.Size {
		return nil, errors.New("夸克下载不完整，未导入")
	}
	return b, nil
}
