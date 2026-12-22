package main

import (
	"archive/zip"
	"bytes"
	_ "embed"
	"encoding/json"
	"encoding/xml"
	"errors"
	"fmt"
	"io"
	"log"
	"math"
	"net/http"
	"path"
	"path/filepath"
	"sort"
	"strconv"
	"strings"

	"github.com/xuri/excelize/v2"
)

//go:embed quiz-template.xlsx
var workbookTemplate []byte

var excelHeaders = []string{"题型", "题干", "答案", "选项A", "选项B", "选项C", "选项D", "解析", "章节", "知识点", "难度分", "试卷", "篇目", "材料", "音频文件", "听力原文", "分值", "题号", "选项E", "选项F", "选项G", "选项H", "更多选项", "资料出处"}
var excelKinds = map[string]string{
	"单选": "single", "多选": "multiple", "判断": "boolean", "填空": "fill", "简答": "short", "解答": "solution", "计算": "calculation", "证明": "proof", "写作": "essay", "材料分析": "analysis", "翻译": "translation", "作图": "drawing", "开放题": "open",
}

type attachment struct {
	Name string `json:"name"`
	Path string `json:"path"`
	Row  int    `json:"row"`
}
type excelDraft struct {
	Bank   Bank         `json:"bank"`
	Audio  []attachment `json:"audio"`
	Rows   []int        `json:"rows"`
	Images int          `json:"images"`
	assets Assets
}

func (s store) excelRoutes(mux *http.ServeMux) {
	mux.HandleFunc("GET /template.xlsx", func(w http.ResponseWriter, r *http.Request) {
		w.Header().Set("Content-Disposition", "attachment; filename=go-quiz.xlsx")
		w.Header().Set("Content-Type", "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet")
		writeBytes(w, workbookTemplate)
	})
	mux.HandleFunc("POST /excel", func(w http.ResponseWriter, r *http.Request) {
		data, err := io.ReadAll(http.MaxBytesReader(w, r.Body, 64<<20))
		if err != nil {
			http.Error(w, "Excel 文件超过 64 MiB", 400)
			return
		}
		draft, err := parseExcel(data)
		if err != nil {
			http.Error(w, err.Error(), 400)
			return
		}
		writeJSON(w, draft)
	})
	mux.HandleFunc("POST /excel/install", func(w http.ResponseWriter, r *http.Request) {
		id, err := s.commitWorkbook(w, r)
		if err != nil {
			http.Error(w, err.Error(), 400)
			return
		}
		writeBytes(w, []byte(id))
	})
}

// Re-read the single workbook on confirmation. No media or question data
// supplied by the preview page is trusted or cached between requests.
func (s store) commitWorkbook(w http.ResponseWriter, r *http.Request) (string, error) {
	r.Body = http.MaxBytesReader(w, r.Body, (64<<20)+(32<<10))
	if err := r.ParseMultipartForm(8 << 20); err != nil {
		return "", errors.New("请只选择一份不超过 64 MiB 的 Excel")
	}
	defer func() {
		if err := r.MultipartForm.RemoveAll(); err != nil {
			log.Printf("清理 Excel 临时文件失败 %v", err)
		}
	}()
	if len(r.MultipartForm.File) != 1 || len(r.MultipartForm.File["workbook"]) != 1 {
		return "", errors.New("请只选择一份 Excel")
	}
	file, _, err := r.FormFile("workbook")
	if err != nil {
		return "", err
	}
	defer closeAndLog(file)
	raw, err := io.ReadAll(file)
	if err != nil {
		return "", err
	}
	d, err := parseExcel(raw)
	if err != nil {
		return "", err
	}
	b := d.Bank
	id := r.PostFormValue("id")
	if id != b.ID && !strings.HasPrefix(id, "excel-") {
		return "", errors.New("工作簿已变化，请重新选择")
	}
	b.ID = id
	b.Title = strings.TrimSpace(r.PostFormValue("title"))
	b.Source = strings.TrimSpace(r.PostFormValue("source"))
	b.License = strings.TrimSpace(r.PostFormValue("license"))
	if b.ID == personal || strings.Contains(strings.ToLower(b.Source), "errrc") {
		return "", errors.New("行测题库需原始许可 ZIP")
	}
	if err = b.validate(); err != nil {
		return "", err
	}
	_, err = s.saveBank(b, d.assets, &bankOption{Status: "new"})
	return b.ID, err
}

// Reject formulas rather than importing cached or stale Excel results.
func checkWorkbook(raw []byte) error {
	z, err := zip.NewReader(bytes.NewReader(raw), int64(len(raw)))
	if err != nil || len(raw) > 64<<20 || len(z.File) > 2000 {
		return errors.New("请选择未加密的 .xlsx 模板文件")
	}
	var size uint64
	for _, entry := range z.File {
		if entry.UncompressedSize64 > 64<<20-size {
			return errors.New("工作簿解压大小超过 64 MiB")
		}
		size += entry.UncompressedSize64
		if strings.HasSuffix(strings.ToLower(entry.Name), "vbaproject.bin") {
			return errors.New("请使用不含宏的模板")
		}
		if !strings.HasPrefix(entry.Name, "xl/worksheets/") || !strings.HasSuffix(entry.Name, ".xml") {
			continue
		}
		if err = checkWorksheet(entry); err != nil {
			return err
		}
	}
	return nil
}
func checkWorksheet(entry *zip.File) error {
	f, err := entry.Open()
	if err != nil {
		return err
	}
	defer closeAndLog(f)
	decoder := xml.NewDecoder(f)
	cell := ""
	for {
		t, err := decoder.Token()
		if err == io.EOF {
			return nil
		}
		if err != nil {
			return err
		}
		tag, ok := t.(xml.StartElement)
		if !ok {
			continue
		}
		switch tag.Name.Local {
		case "c":
			for _, attr := range tag.Attr {
				if attr.Name.Local == "r" {
					cell = attr.Value
				}
			}
		case "f":
			return fmt.Errorf("单元格 %s 含公式，请粘贴为值或改为文本", cell)
		}
	}
}
func parseExcel(raw []byte) (excelDraft, error) {
	d := excelDraft{Audio: []attachment{}, Bank: Bank{ID: esqID("excel", string(raw)), Title: "我的题库", Source: "本地 Excel", License: "仅供个人学习，请遵循原资料许可。"}}
	if err := checkWorkbook(raw); err != nil {
		return d, err
	}
	f, err := excelize.OpenReader(bytes.NewReader(raw), excelize.Options{UnzipSizeLimit: 64 << 20, UnzipXMLSizeLimit: 64 << 20, RawCellValue: true})
	if err != nil {
		return d, fmt.Errorf("无法读取 Excel，请重新下载模板。%w", err)
	}
	defer closeAndLog(f)
	if index, e := f.GetSheetIndex("题目"); e != nil || index < 0 {
		return d, errors.New("找不到「题目」工作表，请用知晴模板")
	}
	pics, err := excelPictures(f)
	if err != nil {
		return d, err
	}
	d.assets = Assets{}
	rows, err := f.Rows("题目")
	if err != nil {
		return d, errors.New("找不到「题目」工作表，请用知晴模板")
	}
	defer closeAndLog(rows)
	var issues []string
	seen := map[string]int{}
	tracks := map[string]bool{}
	headerSize := len(excelHeaders)
	total, n := 0, 0
	for rows.Next() {
		n++
		if n > 10003 {
			return d, errors.New("每份模板最多填写 10000 行，请拆分工作表")
		}
		if n < 3 {
			continue
		}
		row, err := rows.Columns(excelize.Options{RawCellValue: true})
		if err != nil {
			return d, err
		}
		if n == 3 {
			// The original template ends at W. Column X is optional.
			if len(row) == headerSize-1 {
				headerSize--
			}
			if len(row) != headerSize || strings.Join(row, "\t") != strings.Join(excelHeaders[:headerSize], "\t") {
				return d, errors.New("「题目」第 3 行表头已改变，请保留模板列名及顺序")
			}
			continue
		}
		filled := false
		for i, s := range row {
			row[i] = strings.TrimSpace(s)
			if row[i] != "" {
				if i >= headerSize {
					return d, fmt.Errorf("第 %d 行超出模板列范围", n)
				}
				filled = true
			}
			total += len(s)
		}
		if total > 16<<20 {
			return d, errors.New("题目文字总量超过 16 MiB，请拆分工作表")
		}
		if !filled && len(pics[n]) == 0 {
			continue
		}
		cells := map[string]string{}
		for i, v := range row {
			if i < len(excelHeaders) {
				cells[excelHeaders[i]] = v
			}
		}
		for _, v := range cells {
			if strings.Contains(v, "[img:") {
				return d, fmt.Errorf("第 %d 行请直接插入图片", n)
			}
		}
		for _, pic := range pics[n] {
			v := cells[pic.field]
			if v == "#VALUE!" || v == "#值!" {
				v = ""
			}
			cells[pic.field] = strings.TrimSpace(v + "\n[img:" + pic.name + "]")
			d.assets[pic.name] = pic.data
		}
		delete(pics, n)
		q, names, problem := excelQuestion(cells)
		if prev := seen[q.ID]; problem == nil && prev != 0 {
			problem = fmt.Errorf("与第 %d 行题号或内容重复，请填写不同题号", prev)
		}
		if problem != nil {
			issues = append(issues, fmt.Sprintf("第 %d 行 · %s", n, problem))
			if len(issues) >= 20 {
				break
			}
			continue
		}
		seen[q.ID] = n
		for i, name := range names {
			if !tracks[name] {
				d.Audio = append(d.Audio, attachment{name, q.Audio[i], n})
				tracks[name] = true
			}
		}
		d.Rows = append(d.Rows, n)
		d.Bank.Questions = append(d.Bank.Questions, q)
	}
	if err := rows.Error(); err != nil {
		return d, err
	}
	if len(issues) > 0 {
		return d, errors.New(strings.Join(issues, "\n"))
	}
	if len(d.Rows) == 0 {
		return d, errors.New("请在「题目」工作表第 4 行起填写，示例页不会导入")
	}
	if len(pics) > 0 {
		return d, errors.New("图片需要与题目放在同一行")
	}
	d.Images = len(d.assets)
	if err = d.Bank.validate(); err != nil {
		return d, err
	}
	if err = d.readAudio(f, raw); err != nil {
		return d, err
	}
	return d, nil
}
func excelQuestion(c map[string]string) (Question, []string, error) {
	q := Question{ID: c["题号"], Section: c["章节"], Material: c["材料"], Stem: c["题干"], Answer: c["答案"], Explanation: c["解析"], Paper: c["试卷"], OCRSource: c["资料出处"], Unit: c["篇目"], Transcript: c["听力原文"], Rating: 1500, Type: excelKinds[strings.TrimSuffix(c["题型"], "题")]}
	fail := func(msg string) (Question, []string, error) { return Question{}, nil, errors.New(msg) }
	if q.Type == "" {
		return fail("请在题型列使用下拉菜单选择题型")
	}
	if q.Stem == "" || q.Answer == "" {
		return fail("题干和答案必填")
	}
	if q.Section == "" {
		q.Section = "综合"
	}
	if v := c["难度分"]; v != "" {
		n, err := strconv.Atoi(v)
		if err != nil || !validRating(n) {
			return fail("难度分应为 800–4000 的整数")
		}
		q.Rating = n
	}
	if v := c["分值"]; v != "" {
		n, err := strconv.ParseFloat(v, 64)
		if err != nil || math.IsNaN(n) || n <= 0 || n > 1000 {
			return fail("分值应大于 0 且不超过 1000")
		}
		q.Points = n
	}
	for _, v := range strings.FieldsFunc(c["知识点"], func(r rune) bool { return strings.ContainsRune("，,、;；\n", r) }) {
		if name := strings.TrimSpace(v); name != "" {
			q.Tags = append(q.Tags, KnowledgeTag{Name: name})
		}
	}
	if err := q.validateTags(map[string][2]string{}); err != nil {
		return fail(err.Error())
	}
	for i, l := range "ABCDEFGH" {
		if s := c["选项"+string(l)]; s != "" {
			if len(q.Options) != i {
				return fail("选项需从 A 开始连续填写")
			}
			q.Options = append(q.Options, s)
		}
	}
	if s := c["更多选项"]; s != "" {
		if len(q.Options) != 8 {
			return fail("更多选项从 I 开始，需先填完 A 至 H")
		}
		for _, v := range strings.Split(s, "\n") {
			q.Options = append(q.Options, strings.TrimSpace(v))
		}
	}
	switch q.Type {
	case "boolean":
		if len(q.Options) == 0 {
			q.Options = []string{"正确", "错误"}
		}
		switch strings.ToLower(q.Answer) {
		case "a", "对", "正确", "true", "是", "√":
			q.Answer = "A"
		case "b", "错", "错误", "false", "否", "×":
			q.Answer = "B"
		default:
			return fail("判断题答案请填对或错")
		}
	case "single", "multiple":
		letters := strings.Split(strings.Map(func(r rune) rune {
			if strings.ContainsRune(" ,，、;；", r) {
				return -1
			}
			if r >= 'Ａ' && r <= 'Ｚ' {
				return 'A' + r - 'Ａ'
			}
			return r
		}, strings.ToUpper(q.Answer)), "")
		sort.Strings(letters)
		q.Answer = strings.Join(letters, "")
	case "fill":
		for _, blank := range strings.Split(strings.ReplaceAll(q.Answer, "；", ";"), ";") {
			options := strings.Split(blank, "|")
			for i, a := range options {
				options[i] = strings.TrimSpace(a)
			}
			q.Blanks = append(q.Blanks, options)
		}
	}
	if err := q.validateResponse(); err != nil {
		return fail(err.Error())
	}
	var names []string
	if c["音频文件"] != "" {
		q.UnitType = "listening"
		if c["章节"] == "" {
			q.Section = "听力"
		}
		for _, name := range strings.Split(c["音频文件"], "|") {
			name = strings.TrimSpace(name)
			ext := strings.ToLower(path.Ext(name))
			if name == "" || len(name) > 255 || strings.ContainsAny(name, "\\/:*?\"<>\n\r") || !trackPath.MatchString("audio/x"+ext) {
				return fail("音频文件请填带扩展名的 MP3、WAV、OGG 或 M4A 文件名，不填路径")
			}
			names = append(names, name)
			q.Audio = append(q.Audio, "audio/"+esqID("track", name)+ext)
		}
	}
	if err := validateMedia(q, false); err != nil {
		return fail(err.Error())
	}
	if q.ID == "" {
		data, _ := json.Marshal([]any{q.Paper, q.Unit, q.Stem, q.Material, q.Options, q.Audio})
		q.ID = esqID("q", string(data))
	}
	if !key.MatchString(q.ID) || q.ID == "constructor" {
		return fail("题号请用英文字母或数字开头，限 64 位英文、数字、下划线、短横线")
	}
	if q.Explanation == "" {
		q.Explanation = "参考答案为 " + q.Answer + "。"
	}
	return q, names, nil
}

func (s store) installExcel(filename string, raw []byte) (Bank, error) {
	d, err := parseExcel(raw)
	if err != nil {
		return Bank{}, err
	}
	d.Bank.Title = strings.TrimSuffix(filepath.Base(filename), filepath.Ext(filename))
	return s.saveBank(d.Bank, d.assets, nil)
}
