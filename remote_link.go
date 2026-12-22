package main

import (
	"context"
	"errors"
	"fmt"
	"io"
	"net"
	"net/http"
	"net/netip"
	"net/url"
	"path"
	"strings"
	"syscall"
	"time"
)

const maxRemote = 64 << 20
const ghProxy = "https://gh-proxy.com/"

type remoteLink struct {
	singleBank          bool // Uploaded files and Quark shares are standalone banks.
	download            string
	folder              string
	mirror              string
	github              bool
	giteeRepo, giteeRef string
}

var errBadLink = errors.New("请使用 GitHub 或 Gitee 公开仓库、目录、JSON 或 ZIP 文件链接")
var errBadMirror = errors.New("镜像请填写公开 HTTPS 前缀，例如 https://gh-proxy.com/")

func cleanPath(p string) bool {
	if strings.ContainsAny(p, "\\\x00\r\n") {
		return false
	}
	for _, s := range strings.Split(p, "/") {
		if s == "" || s == "." || s == ".." {
			return false
		}
	}
	return true
}

func mirrorPrefix(raw string) (string, error) {
	raw = strings.TrimSpace(raw)
	if raw == "" {
		return "", nil
	}
	u, err := url.Parse(raw)
	if err != nil || u.Scheme != "https" || u.User != nil || u.Host == "" || u.Host != u.Hostname() || u.RawQuery != "" || u.Fragment != "" || u.ForceQuery {
		return "", errBadMirror
	}
	h := strings.ToLower(u.Hostname())
	if !strings.Contains(h, ".") || strings.HasSuffix(h, ".local") || strings.HasSuffix(h, ".localhost") || net.ParseIP(h) != nil {
		return "", errBadMirror
	}
	p := strings.Trim(u.Path, "/")
	if p != "" && !cleanPath(p) {
		return "", errBadMirror
	}
	return strings.TrimRight(u.String(), "/") + "/", nil
}

// Translate human-facing links to public download URLs. Never forward credentials
// or share links' query strings with a mirror.
func resolveLink(raw, mirror string) (remoteLink, error) {
	var result remoteLink
	raw = strings.TrimSpace(raw)
	if len(raw) > 4096 {
		return result, errBadLink
	}
	if !strings.Contains(raw, "://") {
		raw = "https://" + raw
	}
	if strings.HasPrefix(raw, ghProxy+"https://") {
		raw = strings.TrimPrefix(raw, ghProxy)
		mirror = ghProxy
	}
	u, err := url.Parse(raw)
	if err != nil || u.Scheme != "https" || u.User != nil || u.Host != u.Hostname() {
		return result, errBadLink
	}
	host := strings.ToLower(u.Hostname())
	switch host {
	case "github.com", "www.github.com", "raw.githubusercontent.com", "codeload.github.com":
		result.github = true
		result.mirror, err = mirrorPrefix(mirror)
		if err != nil {
			return result, err
		}
	case "gitee.com", "www.gitee.com", "raw.giteeusercontent.com":
	default:
		return result, errBadLink
	}
	p := strings.TrimSuffix(strings.TrimPrefix(u.Path, "/"), "/")
	if !cleanPath(p) {
		return result, errBadLink
	}
	parts := strings.Split(p, "/")
	if len(parts) < 2 {
		return result, errBadLink
	}
	parts[1] = strings.TrimSuffix(parts[1], ".git")
	base := strings.Join(parts[:2], "/")
	if !cleanPath(base) {
		return result, errBadLink
	}
	rest := parts[2:]
	if host == "www.github.com" || host == "www.gitee.com" {
		host = strings.TrimPrefix(host, "www.")
	}
	switch {
	case host == "raw.githubusercontent.com":
		if len(rest) < 2 {
			return result, errBadLink
		}
	case host == "codeload.github.com":
		if len(rest) < 2 || rest[0] != "zip" {
			return result, errBadLink
		}
	case len(rest) == 0 || rest[0] == "tree":
		ref := "HEAD"
		if len(rest) > 0 {
			if len(rest) < 2 {
				return result, errBadLink
			}
			ref = rest[1]
			result.folder = strings.Join(rest[2:], "/")
		}
		if result.github {
			p = base + "/archive/" + ref + ".zip"
		} else {
			p = base + "/repository/archive/" + ref + ".zip"
		}
	case rest[0] == "blob" || rest[0] == "raw":
		if len(rest) < 3 {
			return result, errBadLink
		}
		if result.github {
			host = "raw.githubusercontent.com"
			p = base + "/" + strings.Join(rest[1:], "/")
		} else {
			p = base + "/raw/" + strings.Join(rest[1:], "/")
		}
	case rest[0] == "archive" || rest[0] == "releases" || (rest[0] == "repository" && len(rest) > 2 && rest[1] == "archive"):
		// Direct archive and release asset URLs already point at the bytes.
	default:
		return result, errBadLink
	}
	if host != "codeload.github.com" {
		switch strings.ToLower(path.Ext(p)) {
		case ".json", ".zip", ".esq":
		default:
			return result, errBadLink
		}
	}
	if host == "gitee.com" && strings.HasPrefix(p, base+"/repository/archive/") {
		result.giteeRepo = base
		result.giteeRef = strings.TrimSuffix(strings.TrimPrefix(p, base+"/repository/archive/"), ".zip")
	}
	origin := (&url.URL{Scheme: "https", Host: host, Path: "/" + p}).String()
	result.download = result.mirror + origin
	return result, nil
}

func redirectAllowed(u *url.URL, initial string) bool {
	if u.Scheme != "https" || u.User != nil || u.Host != u.Hostname() {
		return false
	}
	if u.Host == initial {
		return true
	}
	switch strings.ToLower(u.Host) {
	case "github.com", "raw.githubusercontent.com", "codeload.github.com", "objects.githubusercontent.com", "release-assets.githubusercontent.com", "gitee.com", "raw.giteeusercontent.com", "giteeusercontent.com":
		return true
	}
	return false
}

// Check the numeric destination selected by the dialer, not a separate DNS lookup.
func publicAddress(address string) bool {
	ap, err := netip.ParseAddrPort(address)
	if err != nil {
		return false
	}
	ip := ap.Addr().Unmap()
	return ip.IsGlobalUnicast() && !ip.IsPrivate() && !ip.IsLoopback() && !ip.IsLinkLocalUnicast() &&
		!netip.MustParsePrefix("100.64.0.0/10").Contains(ip) && !netip.MustParsePrefix("198.18.0.0/15").Contains(ip) &&
		!netip.MustParsePrefix("64:ff9b::/96").Contains(ip)
}

func downloadBank(ctx context.Context, link remoteLink, limit int64) ([]byte, error) {
	req, err := http.NewRequestWithContext(ctx, "GET", link.download, nil)
	if err != nil {
		return nil, errBadLink
	}
	req.Header.Set("User-Agent", "GoQuiz/"+AppVersion+" (public question bank import)")
	transport := http.DefaultTransport.(*http.Transport).Clone()
	defer transport.CloseIdleConnections()
	transport.ResponseHeaderTimeout = 35 * time.Second
	// Only known origins may use a configured system proxy. Custom mirrors are
	// dialed directly so the local destination guard always applies.
	if link.mirror != "" && link.mirror != ghProxy {
		transport.Proxy = nil
	}
	direct := &net.Dialer{Timeout: 15 * time.Second, Control: func(_, address string, _ syscall.RawConn) error {
		if !publicAddress(address) {
			return errors.New("仅可连接公网地址")
		}
		return nil
	}}
	transport.DialContext = func(ctx context.Context, network, address string) (net.Conn, error) {
		if transport.Proxy != nil {
			// The configured proxy itself can legitimately be on localhost.
			if proxy, _ := transport.Proxy(req); proxy != nil {
				h, _, _ := net.SplitHostPort(address)
				if strings.EqualFold(h, proxy.Hostname()) {
					return (&net.Dialer{Timeout: 15 * time.Second}).DialContext(ctx, network, address)
				}
			}
		}
		return direct.DialContext(ctx, network, address)
	}
	client := &http.Client{Transport: transport, Timeout: 2 * time.Minute, CheckRedirect: func(next *http.Request, via []*http.Request) error {
		if len(via) > 5 || !redirectAllowed(next.URL, req.URL.Host) {
			return errors.New("不支持此重定向")
		}
		return nil
	}}
	res, err := client.Do(req)
	if err != nil {
		if ctx.Err() != nil {
			return nil, ctx.Err()
		}
		return nil, fmt.Errorf("无法连接 %s，请检查网络或切换下载线路", req.URL.Host)
	}
	defer closeAndLog(res.Body)
	if res.StatusCode != http.StatusOK {
		return nil, fmt.Errorf("下载失败（HTTP %d），请检查公开权限、分支和链接", res.StatusCode)
	}
	tooLarge := errors.New("下载超过大小限制，请提供 64 MiB 内的单个题库文件链接")
	if res.ContentLength > limit {
		return nil, tooLarge
	}
	data, err := io.ReadAll(io.LimitReader(res.Body, limit+1))
	if err != nil {
		return nil, errors.New("下载中断，请重试或切换下载线路")
	}
	if int64(len(data)) > limit {
		return nil, tooLarge
	}
	return data, nil
}
