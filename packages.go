package main

import (
	"archive/zip"
	"bytes"
	"encoding/json"
	"errors"
	"fmt"
	"io"
	"net/http"
)

type packageJob struct{ platform, id string }
type emitPackage func(string, []byte) error

func readJobs(r io.Reader) ([]packageJob, error) {
	var plan map[string][]string
	raw, err := io.ReadAll(io.LimitReader(r, 65537))
	if err != nil || len(raw) > 65536 || json.Unmarshal(raw, &plan) != nil {
		return nil, errors.New("打包清单格式错误")
	}
	var jobs []packageJob
	for _, platform := range []string{"bilibili", "douyin", "xiaohongshu"} {
		seen := map[string]bool{}
		for _, id := range plan[platform] {
			if !slug.MatchString(id) {
				return nil, fmt.Errorf("题库 ID 无效 %q", id)
			}
			if !seen[id] {
				jobs = append(jobs, packageJob{platform, id})
				seen[id] = true
			}
		}
		delete(plan, platform)
	}
	if len(plan) > 0 {
		return nil, errors.New("打包清单包含未知平台")
	}
	if len(jobs) == 0 {
		return nil, errors.New("请至少选择一个题库和平台")
	}
	return jobs, nil
}

func (s store) buildJobs(jobs []packageJob, emit emitPackage) error {
	for _, j := range jobs {
		if j.platform == "xiaohongshu" {
			b, err := s.exportBank(j.id)
			if err != nil {
				return fmt.Errorf("%s: %w", j.id, err)
			}
			if err = s.writeMiniTools(b, emit); err != nil {
				return err
			}
			continue
		}
		data, err := s.buildPackage(j.id, j.platform, true)
		if err != nil {
			return fmt.Errorf("%s/%s: %w", j.id, j.platform, err)
		}
		if err = emit(j.id+"/"+j.platform+".zip", data); err != nil {
			return err
		}
	}
	return nil
}

func (s store) packagesHandler(w http.ResponseWriter, r *http.Request) {
	jobs, err := readJobs(r.Body)
	if err != nil {
		http.Error(w, err.Error(), 400)
		return
	}
	var buf bytes.Buffer
	z := zip.NewWriter(&buf)
	err = s.buildJobs(jobs, func(name string, data []byte) error {
		if err := r.Context().Err(); err != nil {
			return err
		}
		if buf.Len()+len(data) > 256<<20 {
			return errors.New("下载合集超过 256 MiB，请分次导出或使用命令行")
		}
		f, err := z.CreateHeader(&zip.FileHeader{Name: name, Method: zip.Store})
		if err != nil {
			return err
		}
		_, err = f.Write(data)
		return err
	})
	if err == nil {
		err = z.Close()
	}
	if err != nil {
		http.Error(w, err.Error(), 400)
		return
	}
	w.Header().Set("Content-Disposition", `attachment; filename="zhiqing-packages.zip"`)
	w.Header().Set("Content-Type", "application/zip")
	if _, err = w.Write(buf.Bytes()); err != nil {
		return
	}
}

// Split only at paper boundaries. Each part carries its own source, original
// license and referenced images. Validate actual compressed and unpacked sizes.
func (s store) writeMiniTools(b Bank, emit emitPackage) error {
	// A source may interleave the sections of several papers. Keep first
	// appearance of each paper, and preserve its own question sequence.
	var groups [][]Question
	indexes := map[string]int{}
	for _, q := range b.Questions {
		n, seen := indexes[q.Paper]
		if !seen || q.Paper == "" {
			n = len(groups)
			indexes[q.Paper] = n
			groups = append(groups, nil)
		}
		groups[n] = append(groups[n], q)
	}
	b.Questions = nil
	var ends []int
	for _, g := range groups {
		b.Questions = append(b.Questions, g...)
		ends = append(ends, len(b.Questions))
	}
	start, number := 0, 1
	for len(ends) > 0 {
		count := len(ends)
		if b.ID == personal && count > 18 {
			count = 18
		}
		for {
			part := b
			part.Questions = b.Questions[start:ends[count-1]]
			name := "xiaohongshu"
			if number > 1 || count < len(ends) {
				name = fmt.Sprintf("xiaohongshu-%02d", number)
				part.Title = fmt.Sprintf("%s · 第 %02d 册", b.Title, number)
			}
			data, ok, err := s.miniTool(part, number)
			if err != nil {
				return err
			}
			if ok {
				if err = emit(b.ID+"/"+name+".zip", data); err != nil {
					return err
				}
				start = ends[count-1]
				ends = ends[count:]
				number++
				break
			}
			if count == 1 {
				return fmt.Errorf("单卷过大，无法放入小红书小工具：%s", part.Questions[0].Paper)
			}
			count = count * 3 / 4
		}
	}
	return nil
}

func (s store) miniTool(b Bank, number int) ([]byte, bool, error) {
	var buf bytes.Buffer
	z := zip.NewWriter(&buf)
	p := appBank{Bank: b}
	if err := s.writePictures(z, &p, "xiaohongshu"); err != nil {
		return nil, false, err
	}
	if number > 1 {
		p.ID = fmt.Sprintf("%s-%02d", b.ID, number)
	}
	raw, err := json.Marshal(p)
	if err != nil {
		return nil, false, err
	}
	js := append([]byte("const bank="), raw...)
	js = append(js, ";\n"...)
	if len(p.Entries) > 0 {
		js = append(js, `bank.questions=bank.entries.map(([q,p])=>({...bank.questions[q],paper:bank.papers[p]}));delete bank.entries;delete bank.papers;`...)
	}
	if err = addFile(z, "bank.js", js); err != nil {
		return nil, false, err
	}
	for _, name := range []string{"index.html", "practice.js", "style.css", "logo.png"} {
		dir := "minitool/"
		if name == "logo.png" {
			dir = "web/"
		}
		body, e := bundle.ReadFile(dir + name)
		if e != nil {
			return nil, false, e
		}
		if name == "practice.js" {
			response, err := bundle.ReadFile("web/response.js")
			if err != nil {
				return nil, false, err
			}
			body = append(response, body...)
		}
		if e = addFile(z, name, body); e != nil {
			return nil, false, e
		}
	}
	if err = z.Close(); err != nil {
		return nil, false, err
	}
	if buf.Len() > 10<<20 {
		return nil, false, nil
	}
	archive, err := zip.NewReader(bytes.NewReader(buf.Bytes()), int64(buf.Len()))
	if err != nil {
		return nil, false, err
	}
	var total uint64
	for _, f := range archive.File {
		total += f.UncompressedSize64
	}
	return buf.Bytes(), len(archive.File) <= miniFileBudget && total <= 30<<20, nil
}
