package main

import (
	"archive/zip"
	"bytes"
	"context"
	"crypto/rand"
	"crypto/sha256"
	"database/sql"
	"encoding/json"
	"errors"
	"fmt"
	"io"
	"log"
	"net/http"
	"net/url"
	"path"
	"sort"
	"strings"
	"sync"
	"time"
)

type bankOption struct {
	ID        string `json:"id"`
	Title     string `json:"title"`
	File      string `json:"file"`
	Count     int    `json:"count"`
	Unique    int    `json:"unique"`
	Papers    int    `json:"papers"`
	Listening int    `json:"listening"`
	Status    string `json:"status"`
	data      []byte
	prior     [32]byte
	digest    [32]byte
}

// A corrected diagram changes the exercise even when its file name stays the same.
func contentDigest(canonical []byte, assets Assets) [32]byte {
	names := make([]string, 0, len(assets))
	for name := range assets {
		names = append(names, name)
	}
	sort.Strings(names)
	h := sha256.New()
	h.Write(canonical)
	for _, name := range names {
		h.Write([]byte(name))
		digest := sha256.Sum256(assets[name])
		h.Write(digest[:])
	}
	return [32]byte(h.Sum(nil))
}

func inspectBank(data []byte, file string) (bankOption, error) {
	b, assets, err := decode(data)
	if err != nil {
		return bankOption{}, err
	}
	o := describeBank(b, assets)
	o.File, o.data = file, data
	return o, nil
}

func describeBank(b Bank, assets Assets) bankOption {
	ids, papers := map[string]bool{}, map[string]bool{}
	for _, part := range b.PaperIndex {
		papers[part.Paper] = true
	}
	listening := 0
	for _, q := range b.Questions {
		ids[q.ID] = true
		if q.Paper != "" {
			papers[q.Paper] = true
		}
		if len(q.Audio) > 0 {
			listening++
		}
	}
	canonical, _ := json.Marshal(b)
	return bankOption{digest: contentDigest(canonical, assets), ID: b.ID, Title: b.Title, Count: len(b.Questions), Unique: len(ids), Papers: len(papers), Listening: listening}
}

// Repository archives have a generated top directory. Inspect only JSON and
// one level of packaged banks. Never extract a remote repository onto disk.
func discoverBanks(ctx context.Context, raw []byte, folder string) ([]bankOption, error) {
	if len(raw) > maxRemote {
		return nil, errors.New("题库下载过大")
	}
	trimmed := bytes.TrimSpace(raw)
	if !bytes.HasPrefix(raw, []byte("PK")) {
		if bytes.HasPrefix(trimmed, []byte("<")) {
			return nil, errors.New("下载到的是网页，请检查公开权限或更换镜像")
		}
		b, err := inspectBank(raw, "")
		if err != nil {
			return nil, fmt.Errorf("不是有效的知晴 JSON：%w", err)
		}
		return []bankOption{b}, nil
	}
	z, err := zip.NewReader(bytes.NewReader(raw), int64(len(raw)))
	if err != nil {
		return nil, errors.New("ZIP 文件损坏或下载不完整")
	}
	if len(z.File) > 20000 {
		return nil, errors.New("仓库文件过多，请粘贴具体题库链接")
	}
	var options []bankOption
	// Native archives include the full upstream Markdown tree or bank.json.
	if folder == "" {
		if b, err := inspectBank(raw, ""); err == nil {
			return []bankOption{b}, nil
		}
	}
	var total uint64
	var checked, archives int
	for _, f := range z.File {
		if ctx.Err() != nil {
			return nil, ctx.Err()
		}
		if f.FileInfo().IsDir() || !cleanPath(f.Name) {
			continue
		}
		name := f.Name
		if _, rel, ok := strings.Cut(name, "/"); ok {
			name = rel
		}
		if folder != "" && !strings.HasPrefix(name, folder+"/") {
			continue
		}
		ext := strings.ToLower(path.Ext(name))
		if ext != ".json" && ext != ".zip" && ext != ".esq" {
			continue
		}
		if ext == ".zip" || ext == ".esq" {
			archives++
		}
		checked++
		if checked > 512 || archives > 16 || f.UncompressedSize64 > maxRemote-total {
			return nil, errors.New("候选文件过多或过大，请粘贴具体题库的文件链接")
		}
		total += f.UncompressedSize64
		r, err := f.Open()
		if err != nil {
			return nil, err
		}
		data, err := io.ReadAll(io.LimitReader(r, int64(f.UncompressedSize64)+1))
		err = errors.Join(err, r.Close())
		if err != nil {
			return nil, fmt.Errorf("无法读取 %s", name)
		}
		if ext == ".json" && !bytes.Contains(data, []byte(`"questions"`)) {
			continue
		}
		if b, err := inspectBank(data, name); err == nil {
			options = append(options, b)
		}
	}
	if len(options) == 0 {
		return nil, errNoBank
	}
	return options, nil
}

type fetchFunc func(context.Context, remoteLink, int64) ([]byte, error)

var errNoBank = errors.New("没有找到可用题库。请提供知晴 JSON、媒体 ZIP、英语 ESQ 或原版行测仓库。")

// Some Gitee repositories serve an HTML download page instead of a ZIP.
// Resolve candidate paths from the public tree, never from arbitrary response URLs.
func giteeOptions(ctx context.Context, link remoteLink, fetch fetchFunc) ([]bankOption, error) {
	endpoint := url.URL{Scheme: "https", Host: "gitee.com", Path: "/api/v5/repos/" + link.giteeRepo + "/git/trees/" + link.giteeRef, RawQuery: "recursive=1"}
	raw, err := fetch(ctx, remoteLink{download: endpoint.String()}, 4<<20)
	if err != nil {
		return nil, err
	}
	var tree struct {
		Tree []struct {
			Path, Type string
			Size       int64
		}
		Truncated bool
	}
	if json.Unmarshal(raw, &tree) != nil || tree.Tree == nil || tree.Truncated {
		return nil, errors.New("未能从 Gitee 取得完整目录，请直接粘贴题库文件的链接")
	}
	var paths []string
	var expected int64
	for _, entry := range tree.Tree {
		if entry.Type != "blob" || !cleanPath(entry.Path) || (link.folder != "" && !strings.HasPrefix(entry.Path, link.folder+"/")) {
			continue
		}
		ext := strings.ToLower(path.Ext(entry.Path))
		if ext != ".json" && ext != ".zip" && ext != ".esq" {
			continue
		}
		if len(paths) >= 24 || entry.Size < 0 || entry.Size > maxRemote-expected {
			return nil, errors.New("该 Gitee 目录较大，请直接粘贴题库文件的链接")
		}
		paths = append(paths, entry.Path)
		expected += entry.Size
	}
	var opts []bankOption
	remaining := int64(maxRemote)
	for _, name := range paths {
		u := url.URL{Scheme: "https", Host: "gitee.com", Path: "/" + link.giteeRepo + "/raw/" + link.giteeRef + "/" + name}
		data, err := fetch(ctx, remoteLink{download: u.String()}, remaining)
		if err != nil {
			return nil, fmt.Errorf("下载 Gitee 文件 %s 失败：%w", name, err)
		}
		remaining -= int64(len(data))
		if b, err := inspectBank(data, name); err == nil {
			opts = append(opts, b)
		}
	}
	if len(opts) == 0 {
		return nil, errNoBank
	}
	return opts, nil
}

func fetchOptions(ctx context.Context, link remoteLink, fetch fetchFunc) ([]bankOption, error) {
	ctx, cancel := context.WithTimeout(ctx, 2*time.Minute)
	defer cancel()
	data, err := fetch(ctx, link, maxRemote)
	if link.giteeRepo != "" && ctx.Err() == nil && (err != nil || bytes.HasPrefix(bytes.TrimSpace(data), []byte("<"))) {
		return giteeOptions(ctx, link, fetch)
	}
	if err != nil {
		return nil, err
	}
	if link.singleBank {
		o, err := inspectBank(data, "")
		if err != nil {
			return nil, err
		}
		return []bankOption{o}, nil
	}
	return discoverBanks(ctx, data, link.folder)
}

func (s store) remoteOptions(ctx context.Context, link remoteLink, fetch fetchFunc) ([]bankOption, error) {
	opts, err := fetchOptions(ctx, link, fetch)
	if err != nil {
		return nil, err
	}
	return s.compareBanks(ctx, opts)
}

// Compare normalized questions and media, independent of the file's name and origin.
func (s store) compareBanks(ctx context.Context, opts []bankOption) ([]bankOption, error) {
	for i := range opts {
		o := &opts[i]
		var old []byte
		err := s.QueryRowContext(ctx, "SELECT body FROM banks WHERE id=?", o.ID).Scan(&old)
		if err == sql.ErrNoRows {
			o.Status = "new"
			continue
		}
		if err != nil {
			return nil, err
		}
		o.prior = sha256.Sum256(old)
		o.Status = "replace"
		var b Bank
		if json.Unmarshal(old, &b) == nil {
			canonical, _ := json.Marshal(b)
			names, e := mediaNames(b)
			if e != nil {
				continue
			}
			local := Assets{}
			for _, name := range names {
				var blob []byte
				e = s.QueryRowContext(ctx, "SELECT body FROM assets WHERE name=?", assetKey(b.ID, name)).Scan(&blob)
				if e == sql.ErrNoRows {
					break
				}
				if e != nil {
					return nil, e
				}
				local[name] = blob
			}
			if e == nil && contentDigest(canonical, local) == o.digest {
				o.Status = "same"
			}
		}
	}
	return opts, nil
}

func (s store) installOption(o bankOption) (Bank, error) {
	b, assets, err := decode(o.data)
	if err != nil {
		return Bank{}, err
	}
	return s.saveBank(b, assets, &o)
}

type importResult struct {
	Unique int    `json:"unique"`
	ID     string `json:"id"`
	Title  string `json:"title"`
	Count  int    `json:"count"`
	Status string `json:"status"`
	Error  string `json:"error,omitempty"`
}

// One transaction per bank. A bad entry must not block unrelated banks or
// silently replace another version of the same bank from a different folder.
func (s store) installAll(opts []bankOption) []importResult {
	seen := map[string][32]byte{}
	conflict := map[string]bool{}
	for _, o := range opts {
		if sum, ok := seen[o.ID]; ok && sum != o.digest {
			conflict[o.ID] = true
		}
		seen[o.ID] = o.digest
	}
	results := make([]importResult, 0, len(seen))
	for _, o := range opts {
		if _, ok := seen[o.ID]; !ok {
			continue
		}
		delete(seen, o.ID)
		result := importResult{ID: o.ID, Title: o.Title, Count: o.Count, Unique: o.Unique, Status: o.Status}
		if conflict[o.ID] {
			result.Error = "仓库中有同 ID 的不同版本，已跳过"
		} else if o.Status == "same" {
			// Avoid decoding and rewriting every image in unchanged banks.
			var current []byte
			if err := s.QueryRow("SELECT body FROM banks WHERE id=?", o.ID).Scan(&current); err != nil || sha256.Sum256(current) != o.prior {
				result.Error = "本地题库已变化，请重新导入"
			}
		} else if _, err := s.installOption(o); err != nil {
			result.Error = err.Error()
		}
		if result.Error != "" {
			result.Status = "failed"
		}
		results = append(results, result)
	}
	return results
}

func (s store) importLink(ctx context.Context, raw, mirror, id string) ([]importResult, error) {
	link, err := resolveLink(raw, mirror)
	if err != nil {
		return nil, err
	}
	opts, err := s.remoteOptions(ctx, link, downloadBank)
	if err != nil {
		return nil, err
	}
	if id != "" {
		var chosen []bankOption
		for _, o := range opts {
			if o.ID == id {
				chosen = append(chosen, o)
			}
		}
		if len(chosen) == 0 {
			return nil, fmt.Errorf("仓库中没有题库 %q", id)
		}
		opts = chosen
	}
	return s.installAll(opts), nil
}

type remotePreview struct {
	Token   string       `json:"token"`
	Choices []bankOption `json:"choices"`
	link    remoteLink
	owner   string // Bind a Quark preview to the authenticated session.
}

// Cache only the most recent preview, and install exactly the bytes reviewed.
func (s store) remoteRoutes(mux *http.ServeMux, fetch fetchFunc, drive *quarkLogin) {
	var mu sync.Mutex
	var preview *remotePreview
	var expiry *time.Timer
	busy := make(chan struct{}, 1)
	mux.HandleFunc("GET /remote/settings", func(w http.ResponseWriter, r *http.Request) {
		var mirror string
		err := s.QueryRow("SELECT v FROM preference WHERE k='github-mirror'").Scan(&mirror)
		if err != nil && !errors.Is(err, sql.ErrNoRows) {
			http.Error(w, "无法读取镜像设置", http.StatusInternalServerError)
			return
		}
		writeJSON(w, map[string]string{"mirror": mirror})
	})
	// Only the source differs. Both paths preview the exact bytes that will be committed.
	stage := func(w http.ResponseWriter, r *http.Request, link remoteLink, owner string, loader fetchFunc) {
		select {
		case busy <- struct{}{}:
			defer func() { <-busy }()
		default:
			http.Error(w, "正在处理题库，请稍后重试", http.StatusConflict)
			return
		}
		opts, err := s.remoteOptions(r.Context(), link, loader)
		if errors.Is(err, errQuarkAuth) {
			http.Error(w, err.Error(), http.StatusUnauthorized)
			return
		}
		if err != nil {
			http.Error(w, err.Error(), 400)
			return
		}
		if r.Context().Err() != nil {
			return
		}
		if owner != "" && !drive.authenticated(r) {
			loginRequired(w)
			return
		}
		batch := &remotePreview{Token: rand.Text(), Choices: opts, link: link, owner: owner}
		mu.Lock()
		if expiry != nil {
			expiry.Stop()
		}
		preview = batch
		token := batch.Token
		expiry = time.AfterFunc(5*time.Minute, func() {
			mu.Lock()
			defer mu.Unlock()
			if preview != nil && preview.Token == token {
				preview = nil
			}
		})
		mu.Unlock()
		writeJSON(w, batch)
	}
	mux.HandleFunc("POST /import/preview", func(w http.ResponseWriter, r *http.Request) {
		stage(w, r, remoteLink{singleBank: true}, "", func(_ context.Context, _ remoteLink, limit int64) ([]byte, error) {
			return io.ReadAll(http.MaxBytesReader(w, r.Body, limit))
		})
	})
	mux.HandleFunc("POST /remote/preview", func(w http.ResponseWriter, r *http.Request) {
		var input struct{ URL, Mirror, Passcode string }
		if json.NewDecoder(http.MaxBytesReader(w, r.Body, 12<<10)).Decode(&input) != nil {
			http.Error(w, "链接无效", 400)
			return
		}
		var link remoteLink
		var err error
		var owner string
		loader := fetch
		if strings.HasPrefix(input.URL, "https://pan.quark.cn/") {
			if drive == nil || input.Mirror != "" {
				http.Error(w, "夸克导入仅支持本机直连", http.StatusForbidden)
				return
			}
			if !drive.authenticated(r) {
				loginRequired(w)
				return
			}
			link.singleBank = true
			owner = drive.session(r)
			cookie := drive.lookup(r)
			if cookie == "" {
				http.Error(w, "请先登录夸克", http.StatusUnauthorized)
				return
			}
			loader = func(ctx context.Context, _ remoteLink, _ int64) ([]byte, error) {
				return downloadQuark(ctx, newDrive(ctx, cookie), cookie, input.URL, input.Passcode)
			}
		} else {
			link, err = resolveLink(input.URL, input.Mirror)
			if err != nil {
				http.Error(w, err.Error(), 400)
				return
			}
		}
		stage(w, r, link, owner, loader)
	})
	commit := func(w http.ResponseWriter, r *http.Request) {
		var pick struct {
			All   bool
			Token string
			Index *int
		}
		if json.NewDecoder(http.MaxBytesReader(w, r.Body, 1024)).Decode(&pick) != nil || pick.All == (pick.Index != nil) {
			http.Error(w, "请选择题库", 400)
			return
		}
		mu.Lock()
		batch := preview
		if batch == nil || batch.Token != pick.Token || (!pick.All && (*pick.Index < 0 || *pick.Index >= len(batch.Choices))) {
			mu.Unlock()
			http.Error(w, "预览失效，请重新导入", http.StatusConflict)
			return
		}
		if batch.owner != "" && (!drive.authenticated(r) || drive.session(r) != batch.owner) {
			mu.Unlock()
			loginRequired(w)
			return
		}
		expiry.Stop()
		expiry = nil
		preview = nil
		mu.Unlock()
		if pick.All {
			results := s.installAll(batch.Choices)
			for _, res := range results {
				if batch.link.github && res.Error == "" {
					s.rememberMirror(batch.link.mirror)
					break
				}
			}
			writeJSON(w, results)
			return
		}
		bank, err := s.installOption(batch.Choices[*pick.Index])
		if err != nil {
			http.Error(w, err.Error(), 400)
			return
		}
		if batch.link.github {
			s.rememberMirror(batch.link.mirror)
		}
		writeBytes(w, []byte(bank.ID))
	}
	mux.HandleFunc("POST /import/commit", commit)
	mux.HandleFunc("POST /remote/commit", commit) // Older clients.
}

// The import is already committed. A preference failure must not invite a retry.
func (s store) rememberMirror(mirror string) {
	if _, err := s.Exec("INSERT OR REPLACE INTO preference VALUES('github-mirror',?)", mirror); err != nil {
		log.Printf("保存镜像设置失败: %v", err)
	}
}
