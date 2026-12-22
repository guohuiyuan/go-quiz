package main

import (
	"archive/zip"
	"bytes"
	"crypto/sha256"
	"encoding/base64"
	"encoding/binary"
	"errors"
	"fmt"
	"image"
	"io"
	"os"
	"path"
	"path/filepath"
	"strings"
	"unicode/utf8"

	"github.com/richardlehane/mscfb"
	"github.com/xuri/excelize/v2"
	"golang.org/x/text/encoding/simplifiedchinese"
)

type excelPicture struct {
	field, name string
	data        []byte
}

func excelPictures(f *excelize.File) (map[int][]excelPicture, error) {
	cells, err := f.GetPictureCells("题目")
	if err != nil {
		return nil, fmt.Errorf("无法读取题目配图：%w", err)
	}
	pictures := map[int][]excelPicture{}
	seen := map[string]bool{}
	for _, cell := range cells {
		if seen[cell] {
			continue
		}
		seen[cell] = true
		col, row, err := excelize.CellNameToCoordinates(cell)
		if err != nil || col < 1 || col > len(excelHeaders) || row < 4 || row > 10003 {
			return nil, fmt.Errorf("请将图片 %s 放在题目所在行", cell)
		}
		field := excelHeaders[col-1]
		if field != "题干" && field != "材料" && field != "解析" && !strings.HasPrefix(field, "选项") {
			return nil, fmt.Errorf("%s 请将图片放在题干、选项、材料或解析列", cell)
		}
		pics, err := f.GetPictures("题目", cell)
		if err != nil || len(pics) == 0 {
			return nil, fmt.Errorf("%s 无法读取图片，请重新插入 PNG 或 JPG 图片", cell)
		}
		for _, pic := range pics {
			cfg, typ, e := image.DecodeConfig(bytes.NewReader(pic.File))
			if e != nil || (typ != "png" && typ != "jpeg") || cfg.Width <= 0 || cfg.Height <= 0 || int64(cfg.Width)*int64(cfg.Height) > 16000000 {
				return nil, fmt.Errorf("%s 请使用不超过 1600 万像素的 PNG 或 JPG", cell)
			}
			name := fmt.Sprintf("images/%x.%s", sha256.Sum256(pic.File), typ)
			pictures[row] = append(pictures[row], excelPicture{field, name, pic.File})
		}
	}
	return pictures, nil
}

func isRecording(name string) bool {
	return trackPath.MatchString("audio/x" + strings.ToLower(filepath.Ext(name)))
}

// Excel preserves ordinary cells across saves, even on systems that disable
// embedded objects. Each row stores one chunk below the cell text limit.
const soundSheet = "知晴录音"
const soundChunk = 22500

func listeningTemplate(files []string) (string, error) {
	if len(files) == 0 || len(files) > 10000 {
		return "", errors.New("请选择 1 到 10000 段录音")
	}
	f, err := excelize.OpenReader(bytes.NewReader(workbookTemplate))
	if err != nil {
		return "", err
	}
	defer closeAndLog(f)
	if _, err = f.NewSheet(soundSheet); err != nil {
		return "", err
	}
	if err = f.SetSheetVisible(soundSheet, false); err != nil {
		return "", err
	}
	remaining := int64(32 << 20)
	names := map[string]bool{}
	row := 1
	for i, file := range files {
		name := filepath.Base(file)
		info, e := os.Stat(file)
		if !isRecording(name) || names[name] || strings.ContainsAny(name, "|\\/:*?\"<>\n\r") || len(name) > 255 || e != nil || !info.Mode().IsRegular() || info.Size() > remaining {
			return "", fmt.Errorf("请检查录音名称、格式、重复文件或总大小（最多 32 MiB）：%s", name)
		}
		names[name] = true
		data, e := os.ReadFile(file)
		if e != nil || audioType("audio/a"+strings.ToLower(filepath.Ext(name)), data) == "" {
			return "", fmt.Errorf("无法读取录音 %s", name)
		}
		remaining -= int64(len(data))
		if err = f.SetCellStr("题目", fmt.Sprintf("O%d", 4+i), name); err != nil {
			return "", err
		}
		for start := 0; start < len(data); start += soundChunk {
			chunk := base64.StdEncoding.EncodeToString(data[start:min(start+soundChunk, len(data))])
			if err = f.SetSheetRow(soundSheet, fmt.Sprintf("A%d", row), &[]string{name, chunk}); err != nil {
				return "", err
			}
			row++
		}
	}
	buf, err := f.WriteToBuffer()
	if err != nil {
		return "", err
	}
	if err = checkWorkbook(buf.Bytes()); err != nil {
		return "", err
	}
	base := strings.TrimSuffix(files[0], filepath.Ext(files[0])) + "-听力题库"
	for i := 1; i < 1000; i++ {
		dest := base + ".xlsx"
		if i > 1 {
			dest = fmt.Sprintf("%s (%d).xlsx", base, i)
		}
		out, e := os.OpenFile(dest, os.O_CREATE|os.O_EXCL|os.O_WRONLY, 0600)
		if errors.Is(e, os.ErrExist) {
			continue
		}
		if e != nil {
			return "", e
		}
		_, e = buf.WriteTo(out)
		if err = out.Close(); e == nil {
			e = err
		}
		if e != nil {
			_ = os.Remove(dest)
			return "", e
		}
		return dest, nil
	}
	return "", errors.New("同名文件太多")
}

func (d *excelDraft) readAudio(f *excelize.File, raw []byte) error {
	if len(d.Audio) == 0 {
		return nil
	}
	needed := map[string]string{}
	for _, ref := range d.Audio {
		needed[ref.Name] = ref.Path
	}
	if index, _ := f.GetSheetIndex(soundSheet); index >= 0 {
		rows, err := f.Rows(soundSheet)
		if err != nil {
			return err
		}
		defer closeAndLog(rows)
		total := 0
		for rows.Next() {
			values, err := rows.Columns()
			if err != nil {
				return err
			}
			if len(values) == 0 {
				continue
			}
			if len(values) != 2 {
				return errors.New("内置录音数据不完整")
			}
			key := needed[values[0]]
			if key == "" {
				continue
			}
			data, err := base64.StdEncoding.DecodeString(values[1])
			total += len(data)
			if err != nil || total > 32<<20 {
				return errors.New("内置录音损坏或超过 32 MiB")
			}
			d.assets[key] = append(d.assets[key], data...)
		}
		if err = rows.Error(); err != nil {
			return err
		}
	}
	// Read only packaged file bytes. Never activate objects, resolve links
	// or open an original path recorded by the author.
	z, err := zip.NewReader(bytes.NewReader(raw), int64(len(raw)))
	if err != nil {
		return err
	}
	for _, item := range z.File {
		if !strings.HasPrefix(item.Name, "xl/embeddings/") && !strings.HasPrefix(item.Name, "xl/media/") {
			continue
		}
		name := path.Base(item.Name)
		bin := strings.HasSuffix(strings.ToLower(name), ".bin") && strings.HasPrefix(item.Name, "xl/embeddings/")
		if !bin && needed[name] == "" {
			continue
		}
		src, e := item.Open()
		if e != nil {
			return e
		}
		data, e := io.ReadAll(src)
		closeAndLog(src)
		if e != nil {
			return e
		}
		if bin {
			name, data = packageAudio(data)
		}
		if key := needed[name]; key != "" {
			if d.assets[key] != nil {
				return fmt.Errorf("工作簿里有多份同名录音 %s", name)
			}
			d.assets[key] = data
		}
	}
	for _, ref := range d.Audio {
		data := d.assets[ref.Path]
		if len(data) == 0 {
			return fmt.Errorf("第 %d 行找不到内置录音 %s。请把录音拖到知晴程序图标生成听力模板，或在 Excel 中嵌入该文件", ref.Row, ref.Name)
		}
		if audioType(ref.Path, data) == "" {
			return fmt.Errorf("第 %d 行录音格式无效 %s", ref.Row, ref.Name)
		}
	}
	return nil
}

func packageAudio(data []byte) (string, []byte) {
	doc, err := mscfb.New(bytes.NewReader(data))
	if err != nil {
		return "", nil
	}
	for _, entry := range doc.File {
		if strings.TrimPrefix(entry.Name, "\x01") != "Ole10Native" || entry.Size < 6 || entry.Size > int64(len(data)) {
			continue
		}
		native, err := io.ReadAll(io.LimitReader(entry, entry.Size))
		if err == nil {
			return nativeAudio(native)
		}
	}
	return "", nil
}

func nativeAudio(data []byte) (string, []byte) {
	if len(data) < 6 || binary.LittleEndian.Uint16(data[4:]) != 2 {
		return "", nil
	}
	label, rest, ok := bytes.Cut(data[6:], []byte{0})
	if !ok {
		return "", nil
	}
	_, rest, ok = bytes.Cut(rest, []byte{0}) // source path
	if !ok || len(rest) < 8 {
		return "", nil
	}
	_, rest, ok = bytes.Cut(rest[8:], []byte{0}) // flags, temporary path length and path
	if !ok || len(rest) < 4 {
		return "", nil
	}
	n := binary.LittleEndian.Uint32(rest)
	if uint64(n) > uint64(len(rest)-4) {
		return "", nil
	}
	if !utf8.Valid(label) {
		label, _ = simplifiedchinese.GBK.NewDecoder().Bytes(label)
	}
	return string(label), rest[4 : 4+n]
}
