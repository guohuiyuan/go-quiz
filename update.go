package main

import (
	"archive/tar"
	"archive/zip"
	"compress/gzip"
	"context"
	"crypto/sha256"
	"encoding/json"
	"errors"
	"fmt"
	"io"
	"net/http"
	"os"
	"os/exec"
	"path/filepath"
	"runtime"
	"strings"
	"sync"
	"time"

	"golang.org/x/mod/semver"
)

const releaseAPI = "https://api.github.com/repos/guohuiyuan/go-quiz/releases/latest"
const releaseBase = "https://github.com/guohuiyuan/go-quiz/releases/download/"
const updateLimit = 200 << 20

type releaseFile struct {
	Name   string `json:"name"`
	Size   int64  `json:"size"`
	Digest string `json:"digest"`
	URL    string `json:"browser_download_url"`
}
type releaseInfo struct {
	Tag        string        `json:"tag_name"`
	Prerelease bool          `json:"prerelease"`
	Draft      bool          `json:"draft"`
	Assets     []releaseFile `json:"assets"`
	Available  bool          `json:"available"`
}
type updateTarget struct {
	asset, exe, installer string
}

var nativeDesktop bool

func platformTarget() updateTarget {
	if runtime.GOOS == "android" && runtime.GOARCH == "arm64" && androidUpdateDir != "" {
		return updateTarget{asset: "go-quiz-android-arm64.apk", installer: "android"}
	}
	if !nativeDesktop {
		return updateTarget{}
	}
	exe, err := os.Executable()
	if err != nil {
		return updateTarget{}
	}
	stem := "go-quiz-desktop-" + runtime.GOOS + "-" + runtime.GOARCH
	switch runtime.GOOS {
	case "windows":
		if runtime.GOARCH == "amd64" {
			return updateTarget{asset: stem + ".zip", exe: exe}
		}
	case "linux":
		if runtime.GOARCH != "amd64" {
			break
		}
		if dir, image := os.Getenv("APPDIR"), os.Getenv("APPIMAGE"); filepath.IsAbs(dir) && strings.HasPrefix(exe, filepath.Clean(dir)+"/") && filepath.IsAbs(image) && strings.HasSuffix(image, ".AppImage") {
			return updateTarget{asset: stem + ".AppImage", exe: image}
		}
		if filepath.Dir(exe) == "/usr/bin" {
			suffix := ".deb"
			if _, err := os.Stat("/etc/debian_version"); err != nil {
				suffix = ".rpm"
			}
			return updateTarget{asset: stem + suffix, installer: "xdg-open"}
		}
		return updateTarget{asset: stem + ".tar.gz", exe: exe}
	case "darwin":
		return updateTarget{asset: stem + ".pkg", installer: "/usr/bin/open"}
	}
	return updateTarget{}
}

type updater struct {
	client    *http.Client
	target    updateTarget
	mu        sync.Mutex
	installed bool
}

func newUpdater(target updateTarget) *updater {
	return &updater{target: target, client: &http.Client{Timeout: 4 * time.Minute, CheckRedirect: func(r *http.Request, via []*http.Request) error {
		if len(via) > 4 || r.URL.Scheme != "https" || r.URL.User != nil || (r.URL.Host != "release-assets.githubusercontent.com" && r.URL.Host != "objects.githubusercontent.com" && r.URL.Host != "github.com") {
			return errors.New("不支持的更新跳转")
		}
		return nil
	}}}
}
func (u *updater) get(ctx context.Context, address string) (io.ReadCloser, error) {
	req, err := http.NewRequestWithContext(ctx, "GET", address, nil)
	if err != nil {
		return nil, err
	}
	req.Header.Set("User-Agent", "go-quiz/"+AppVersion)
	if address == releaseAPI {
		req.Header.Set("Accept", "application/vnd.github+json")
	}
	res, err := u.client.Do(req)
	if err != nil {
		return nil, errors.New("无法连接 GitHub，请检查网络后重试")
	}
	if res.StatusCode != 200 {
		closeAndLog(res.Body)
		return nil, fmt.Errorf("GitHub 返回 HTTP %d，请稍后重试", res.StatusCode)
	}
	return res.Body, nil
}
func (u *updater) latest(ctx context.Context) (releaseInfo, error) {
	ctx, cancel := context.WithTimeout(ctx, 20*time.Second)
	defer cancel()
	var rel releaseInfo
	body, err := u.get(ctx, releaseAPI)
	if err != nil {
		return rel, err
	}
	defer closeAndLog(body)
	if json.NewDecoder(io.LimitReader(body, 2<<20)).Decode(&rel) != nil || rel.Draft || rel.Prerelease || !semver.IsValid(rel.Tag) || semver.Canonical(rel.Tag) != rel.Tag || semver.Prerelease(rel.Tag) != "" {
		return releaseInfo{}, errors.New("未获取到有效的正式版本")
	}
	rel.Available = semver.Compare(rel.Tag, "v"+AppVersion) > 0
	return rel, nil
}
func (u *updater) install(ctx context.Context, tag string) error {
	if !u.mu.TryLock() {
		return errors.New("更新正在进行中")
	}
	defer u.mu.Unlock()
	t := u.target
	if t.asset == "" {
		return errors.New("当前平台请手动安装发行包")
	}
	if u.installed {
		return errors.New("新版本已安装，请退出后重新打开知晴")
	}
	// Do not accept file paths, URLs or checksums from the browser.
	r, err := u.latest(ctx)
	if err != nil {
		return err
	}
	if !r.Available || r.Tag != tag {
		return errors.New("版本已变更，请重新检查更新")
	}
	var asset releaseFile
	for _, f := range r.Assets {
		if f.Name == t.asset {
			asset = f
			break
		}
	}
	if asset.URL != releaseBase+r.Tag+"/"+t.asset || asset.Size <= 0 || asset.Size > updateLimit || !strings.HasPrefix(asset.Digest, "sha256:") || len(asset.Digest) != 71 {
		return errors.New("正式版缺少适用的更新包或校验信息")
	}
	dir := filepath.Dir(t.exe)
	if t.installer != "" {
		if t.installer == "android" {
			dir = androidUpdateDir
		} else {
			dir, err = os.UserCacheDir()
			if err != nil {
				return err
			}
			dir = filepath.Join(dir, "go-quiz", "updates", r.Tag)
		}
		if err = os.MkdirAll(dir, 0700); err != nil {
			return err
		}
	}
	temp, err := os.MkdirTemp(dir, ".go-quiz-update-")
	if err != nil {
		return errors.New("无法写入安装目录，请将软件放在可写目录或手动安装")
	}
	defer func() { _ = os.RemoveAll(temp) }()
	file := filepath.Join(temp, t.asset)
	if err = u.download(ctx, asset, file); err != nil {
		return err
	}
	if t.installer != "" {
		final := filepath.Join(dir, t.asset)
		if err = os.Rename(file, final); err != nil {
			return err
		}
		if t.installer == "android" {
			return nil
		}
		if err = exec.Command(t.installer, final).Start(); err != nil {
			return fmt.Errorf("请手动打开已校验的安装包 %s", final)
		}
		return nil
	}
	next := filepath.Join(temp, "next")
	if err = unpackUpdate(file, next); err != nil {
		return err
	}
	if ctx.Err() != nil {
		return ctx.Err()
	}
	if err = replaceProgram(t.exe, next); err != nil {
		return err
	}
	u.installed = true
	return nil
}

func (u *updater) download(ctx context.Context, f releaseFile, path string) error {
	body, err := u.get(ctx, f.URL)
	if err != nil {
		return err
	}
	defer closeAndLog(body)
	dst, err := os.OpenFile(path, os.O_WRONLY|os.O_CREATE|os.O_EXCL, 0600)
	if err != nil {
		return err
	}
	h := sha256.New()
	n, err := io.Copy(io.MultiWriter(h, dst), io.LimitReader(body, f.Size+1))
	if err = errors.Join(err, dst.Close()); err != nil || n != f.Size || fmt.Sprintf("sha256:%x", h.Sum(nil)) != strings.ToLower(f.Digest) {
		return errors.New("下载不完整或 SHA-256 校验失败，未安装")
	}
	return nil
}
func unpackUpdate(file, next string) error {
	if strings.HasSuffix(file, ".AppImage") {
		if err := os.Chmod(file, 0755); err != nil {
			return err
		}
		return os.Rename(file, next)
	}
	var src io.Reader
	if strings.HasSuffix(file, ".zip") {
		z, err := zip.OpenReader(file)
		if err != nil {
			return err
		}
		defer closeAndLog(z)
		for _, f := range z.File {
			if f.Name != "go-quiz.exe" || !f.Mode().IsRegular() {
				continue
			}
			rc, err := f.Open()
			if err != nil {
				return err
			}
			defer closeAndLog(rc)
			src = rc
			break
		}
	} else {
		f, err := os.Open(file)
		if err != nil {
			return err
		}
		defer closeAndLog(f)
		gz, err := gzip.NewReader(f)
		if err != nil {
			return err
		}
		defer closeAndLog(gz)
		tr := tar.NewReader(gz)
		for {
			hdr, err := tr.Next()
			if err == io.EOF {
				break
			}
			if err != nil {
				return err
			}
			if hdr.Name == "go-quiz" && hdr.Typeflag == tar.TypeReg {
				src = tr
				break
			}
		}
	}
	if src == nil {
		return errors.New("更新包中没有找到知晴程序")
	}
	dest, err := os.OpenFile(next, os.O_CREATE|os.O_EXCL|os.O_WRONLY, 0755)
	if err != nil {
		return err
	}
	n, err := io.Copy(dest, io.LimitReader(src, updateLimit+1))
	if err = errors.Join(err, dest.Close()); err != nil || n == 0 || n > updateLimit {
		return errors.New("解压程序失败，已停止安装")
	}
	return nil
}
func replaceProgram(exe, next string) error {
	backup := exe + ".go-quiz-previous"
	if err := os.Rename(exe, backup); err != nil {
		return errors.New("无法备份当前程序，请检查安装目录权限")
	}
	if err := os.Rename(next, exe); err != nil {
		if os.Rename(backup, exe) != nil {
			return fmt.Errorf("请将 %s 改回原文件名", backup)
		}
		return errors.New("安装未完成，已恢复旧版本")
	}
	return nil
}

var androidUpdateDir string

func (s store) updateRoutes(mux *http.ServeMux, u *updater) {
	mux.HandleFunc("GET /updates/info", func(w http.ResponseWriter, r *http.Request) {
		var v string
		_ = s.QueryRow("SELECT v FROM preference WHERE k='auto-update-check'").Scan(&v)
		writeJSON(w, map[string]any{"version": "v" + AppVersion, "automatic": v != "off", "asset": u.target.asset, "installer": u.target.installer})
	})
	mux.HandleFunc("POST /updates/auto", func(w http.ResponseWriter, r *http.Request) {
		var enabled bool
		if json.NewDecoder(io.LimitReader(r.Body, 20)).Decode(&enabled) != nil {
			http.Error(w, "设置无效", 400)
			return
		}
		value := "off"
		if enabled {
			value = "on"
		}
		if _, err := s.Exec("INSERT OR REPLACE INTO preference VALUES('auto-update-check',?)", value); err != nil {
			http.Error(w, "无法保存设置", 500)
			return
		}
		writeJSON(w, enabled)
	})
	mux.HandleFunc("POST /updates/latest", func(w http.ResponseWriter, r *http.Request) {
		rel, err := u.latest(r.Context())
		if err != nil {
			http.Error(w, err.Error(), http.StatusBadGateway)
			return
		}
		writeJSON(w, rel)
	})
	mux.HandleFunc("POST /updates/install", func(w http.ResponseWriter, r *http.Request) {
		data, err := io.ReadAll(http.MaxBytesReader(w, r.Body, 128))
		if err != nil {
			http.Error(w, "版本无效", 400)
			return
		}
		if err = u.install(r.Context(), string(data)); err != nil {
			http.Error(w, err.Error(), 400)
			return
		}
		writeJSON(w, true)
	})
}
