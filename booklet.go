package main

import (
	"bytes"
	_ "embed"
	"errors"
	"fmt"
	"github.com/signintech/gopdf"
	"image"
	"image/draw"
	_ "image/jpeg"
	"image/png"
	"strconv"
	"strings"
)

//go:embed fonts/Serif.ttf
var serif []byte

type sheetStyle struct {
	width, height, left, top, bottom, size float64
	slots                                  int
	name                                   string
}

var styles = map[string]sheetStyle{
	"portrait": {595.28, 841.89, 56, 91, 55, 11.5, 3, "竖版"},
	"wide":     {567, 425.28, 30, 72, 36, 12, 1, "横版"},
	"quick":    {595.28, 841.89, 56, 91, 53, 10.5, 7, "速刷"},
}

// Never split inside a line or image.
type piece struct {
	text    string
	x, w, h float64
	img     []byte
}
type row struct {
	answer bool
	parts  []piece
	height float64
}
type block struct {
	no        int
	section   string
	continued bool
	lines     []row
	height    float64
}
type sheet struct {
	blocks []block
	used   float64
}
type chapter struct {
	title string
	start int
}
type volume struct {
	label string
	pages []sheet
	toc   []chapter
}
type workbook struct {
	sheetStyle
	title, origin      string
	personal           bool
	lookup             func(string) ([]byte, error)
	widths             map[rune]float64
	pdf                *gopdf.GoPdf
	questions, answers volume
	err                error
}

func (b *workbook) init() error {
	b.pdf = &gopdf.GoPdf{}
	b.pdf.Start(gopdf.Config{PageSize: gopdf.Rect{W: b.width, H: b.height}})
	if err := b.pdf.AddTTFFontData("song", serif); err != nil {
		return err
	}
	return b.pdf.SetFont("song", "", b.size)
}
func (b *workbook) measure(r rune) float64 {
	if n, ok := b.widths[r]; ok {
		return n
	}
	w, err := b.pdf.MeasureTextWidth(string(r))
	if err != nil {
		b.err = err
	}
	b.widths[r] = w
	return w
}

// GoPDF only accepts non-interlaced PNGs with up to 8 bits per channel.
// Decode exceptional images in memory, leaving the source bank untouched.
func pdfPNG(data []byte, cfg image.Config) ([]byte, error) {
	if cfg.Height <= 0 || cfg.Width > (16<<20)/cfg.Height {
		return nil, errors.New("配图像素过多")
	}
	img, err := png.Decode(bytes.NewReader(data))
	if err != nil {
		return nil, err
	}
	rgba := image.NewNRGBA(img.Bounds())
	draw.Draw(rgba, rgba.Bounds(), img, img.Bounds().Min, draw.Src)
	var buf bytes.Buffer
	if err = png.Encode(&buf, rgba); err != nil {
		return nil, err
	}
	return buf.Bytes(), nil
}

func (b *workbook) emptyLine() row {
	return row{height: b.size * 1.55}
}

func (b *workbook) lines(s string, width float64) []row {
	var rows []row
	line := b.emptyLine()
	x := 0.0
	var text strings.Builder
	begin := 0.0
	flush := func() {
		if text.Len() > 0 {
			line.parts = append(line.parts, piece{text: text.String(), x: begin})
			text.Reset()
		}
	}
	newline := func() {
		flush()
		if len(line.parts) > 0 {
			rows = append(rows, line)
		}
		line = b.emptyLine()
		x = 0
	}
	write := func(str string) {
		for _, r := range str {
			if r == '\r' {
				continue
			}
			if r == '\n' {
				newline()
				continue
			}
			if r == '\t' || r == '\u00a0' {
				r = ' '
			}
			w := b.measure(r)
			if x+w > width-2 {
				newline()
			}
			if x == 0 && r == ' ' {
				continue
			}
			if text.Len() == 0 {
				begin = x
			}
			text.WriteRune(r)
			x += w
		}
	}
	if b.lookup != nil && strings.Contains(s, "[img:") {
		pos := 0
		for _, loc := range imageToken.FindAllStringIndex(s, -1) {
			write(s[pos:loc[0]])
			flush()
			name := s[loc[0]+5 : loc[1]-1]
			pos = loc[1]
			data, err := b.lookup(name)
			if err != nil {
				b.err = fmt.Errorf("缺少配图 %s: %w", name, err)
				return nil
			}
			cfg, format, err := image.DecodeConfig(bytes.NewReader(data))
			if err != nil {
				b.err = err
				return nil
			}
			if format == "png" && len(data) > 28 && (data[28] != 0 || data[24] > 8) {
				data, err = pdfPNG(data, cfg)
				if err != nil {
					b.err = fmt.Errorf("转换配图 %s: %w", name, err)
					return nil
				}
			}
			w, h := float64(cfg.Width), float64(cfg.Height)
			scale := min(.72, width/w, (b.height-b.top-b.bottom-38)/h)
			if strings.HasPrefix(name, "公式图/") {
				scale = min(scale, 2.1*b.size/h)
			}
			w *= scale
			h *= scale
			if x+w > width {
				newline()
			}
			line.parts = append(line.parts, piece{img: data, x: x, w: w, h: h})
			line.height = max(line.height, h+4)
			x += w + 1
		}
		s = s[pos:]
	}
	write(s)
	newline()
	return rows
}
func (b *workbook) options(q Question, w float64) []row {
	cols := 2
	if b.slots == 7 {
		cols = 4
	}
	opts := make([]string, len(q.Options))
	for i, o := range q.Options {
		opts[i] = string(rune('A'+i)) + ". " + o
		if strings.Contains(o, "[img:") {
			cols = min(cols, 2)
		}
		for cols > 1 && len(b.lines(opts[i], w/float64(cols)-10)) > 1 {
			cols /= 2
		}
	}
	var rows []row
	for i := 0; i < len(opts); i += cols {
		var group row
		for j := 0; j < cols && i+j < len(opts); j++ {
			lines := b.lines(opts[i+j], w/float64(cols)-10)
			if cols == 1 {
				rows = append(rows, lines...)
				break
			}
			if len(lines) == 0 {
				continue
			}
			for _, p := range lines[0].parts {
				p.x += float64(j)*w/float64(cols) + 6
				group.parts = append(group.parts, p)
			}
			group.height = max(group.height, lines[0].height+2)
		}
		if cols > 1 {
			rows = append(rows, group)
		}
	}
	return rows
}
func takeRows(rows []row, space float64) ([]row, []row, float64) {
	sum := 0.0
	i := 0
	for i < len(rows) && sum+rows[i].height <= space {
		sum += rows[i].height
		i++
	}
	return rows[:i], rows[i:], sum
}

// Each volume flows independently. A long solution never creates a blank
// continuation in the question booklet, and writing space is never repeated.
func (b *workbook) paginate(v *volume, no int, section string, newSection bool, lines []row) error {
	available := b.height - b.top - b.bottom
	continued := false
	for len(lines) > 0 {
		rows, rest, used := takeRows(lines, available-12)
		if len(rows) == 0 {
			return errors.New("题目图片过大，无法排版")
		}
		h := used + 12
		n := len(v.pages)
		if n == 0 || continued || len(v.pages[n-1].blocks) >= b.slots || v.pages[n-1].used+h > available {
			v.pages = append(v.pages, sheet{})
		}
		if !continued && newSection {
			v.toc = append(v.toc, chapter{fmt.Sprintf("第 %02d 题起　%s", no, section), len(v.pages)})
		}
		pg := &v.pages[len(v.pages)-1]
		pg.blocks = append(pg.blocks, block{no, section, continued, rows, h})
		pg.used += h
		lines = rest
		continued = true
	}
	return nil
}

func (b *workbook) plan(qs []Question, explain bool) error {
	if err := b.init(); err != nil {
		return err
	}
	b.widths = make(map[rune]float64)
	b.questions = volume{label: "题目"}
	b.answers = volume{label: "答案"}
	width := b.width - 2*b.left - 34
	for i, q := range qs {
		body := b.lines(q.Material, width)
		if len(body) > 0 {
			body[len(body)-1].height += 4
		}
		if len(q.Audio) > 0 {
			body = append(body, b.lines("听力 · "+strings.Join(q.Audio, " / "), width)...)
		}
		body = append(body, b.lines(q.Stem, width)...)
		answer := "参考答案  " + q.Answer
		if len(q.Options) > 0 {
			body = append(body, b.options(q, width)...)
			answer = "参考答案  【" + q.Answer + "】"
			for _, c := range q.Answer {
				answer += "  " + q.Options[c-'A']
			}
		}
		sol := append([]row(nil), body...)
		if len(sol) > 0 {
			sol[len(sol)-1].height += 5
		}
		if len(q.Options) == 0 {
			lines := 5
			if q.Type == "fill" {
				lines = max(1, len(q.Blanks))
			}
			if q.Type == "essay" || q.Type == "drawing" {
				lines = 10
			}
			for j := 0; j < lines; j++ {
				body = append(body, b.emptyLine())
			}
		}
		answerRows := b.lines(answer, width)
		for i := range answerRows {
			answerRows[i].answer = true
		}
		sol = append(sol, answerRows...)
		if explain && q.Transcript != "" {
			sol = append(sol, b.lines("听力原文 · "+q.Transcript, width)...)
		}
		if explain && q.Explanation != "" {
			sol = append(sol, b.lines(q.Explanation, width)...)
		}
		source := fmt.Sprintf("%d 分  ·  %s", q.Rating, q.Section)
		if q.Paper != "" {
			source += "  ·  " + q.Paper
		}
		var names []string
		for _, tag := range q.knowledgeTags() {
			names = append(names, tag.Name)
		}
		if len(names) > 0 {
			sol = append(sol, b.lines("知识点  "+strings.Join(names, "、"), width)...)
		}
		sol = append(sol, b.lines(source+"  ·  "+q.ID, width)...)
		if b.err != nil {
			return b.err
		}
		newSection := i == 0 || q.Section != qs[i-1].Section
		if err := b.paginate(&b.questions, i+1, q.Section, newSection, body); err != nil {
			return err
		}
		if err := b.paginate(&b.answers, i+1, q.Section, newSection, sol); err != nil {
			return err
		}
	}
	return nil
}

func (b *workbook) text(x, y, size float64, s string) {
	if !b.setSize(size) {
		return
	}
	b.pdf.SetXY(x, y)
	b.err = b.pdf.Text(s)
}
func (b *workbook) setSize(size float64) bool {
	if b.err == nil {
		b.err = b.pdf.SetFontSize(size)
	}
	return b.err == nil
}
func (b *workbook) right(y, size float64, s string) {
	if !b.setSize(size) {
		return
	}
	w, err := b.pdf.MeasureTextWidth(s)
	if err != nil {
		b.err = err
		return
	}
	b.pdf.SetXY(b.width-b.left-w, y)
	b.err = b.pdf.Text(s)
}
func short(s string, n int) string {
	r := []rune(strings.Join(strings.Fields(s), " "))
	if len(r) > n {
		return string(r[:n-1]) + "…"
	}
	return string(r)
}
func (b *workbook) header(label string) {
	p := b.pdf
	p.AddPage()
	p.SetTextColor(47, 49, 53)
	p.SetStrokeColor(110, 112, 117)
	p.SetLineWidth(.55)
	title := short(b.title, 21) + "做题本【" + label + "】"
	if b.slots == 1 {
		p.SetFillColor(47, 140, 128)
		p.RectFromUpperLeftWithStyle(27, 10, b.width-54, 24, "F")
		p.SetFillColor(255, 255, 255)
		for i := 0; i < 3; i++ {
			p.RectFromUpperLeftWithStyle(b.width-88+20*float64(i), 10, 9, 24, "F")
		}
		p.SetTextColor(255, 255, 255)
		b.text(34, 26, 11, "知晴  ·  "+title)
	} else {
		if b.slots == 7 {
			title += "  速刷版"
		}
		b.text(b.left, 45, 9, "知晴  ·  "+short(b.origin, 19))
		b.right(45, 9.5, title)
		p.Line(b.left, 49, b.width-b.left, 49)
	}
	p.SetTextColor(31, 36, 41)
}
func (b *workbook) draw(index int, pg sheet, label, peer string) {
	p := b.pdf
	y := b.top - 17
	if b.slots == 1 {
		y = 55
	}
	first, last := pg.blocks[0], pg.blocks[len(pg.blocks)-1]
	caption := first.section
	for _, a := range pg.blocks {
		if a.section != caption {
			caption = "综合练习"
			break
		}
	}
	if first.no != last.no {
		caption += fmt.Sprintf("　%02d – %02d", first.no, last.no)
	}
	p.SetY(0)
	p.SetAnchor(strconv.Itoa(index))
	b.text(b.left, y, 11.5, short(caption, 24))
	p.SetTextColor(100, 105, 108)
	if peer != "" {
		b.right(y, 9, "点击题号查看"+peer)
	}
	footer := fmt.Sprintf("第 %d 页", index)
	if b.slots == 1 {
		footer = short(caption, 18) + "    /    " + strconv.Itoa(index)
	}
	if !b.setSize(9) {
		return
	}
	w, err := p.MeasureTextWidth(footer)
	if err != nil {
		b.err = err
		return
	}
	b.text((b.width-w)/2, b.height-22, 9, footer)
	if b.personal {
		b.text(b.left, b.height-22, 8, "ERRRC/xingcezhenti · 仅供个人学习")
	}
	extra := (b.height - b.top - b.bottom - pg.used) / float64(b.slots)
	y = b.top
	for _, a := range pg.blocks {
		p.SetTextColor(30, 34, 38)
		no := fmt.Sprintf("%02d.", a.no)
		if a.continued {
			no += "续"
		}
		if peer != "" {
			p.SetTextColor(0, 97, 94)
			if !a.continued {
				p.SetY(y)
				p.SetAnchor(label + strconv.Itoa(a.no))
			}
			p.AddInternalLink(peer+strconv.Itoa(a.no), b.left, y, 32, b.size*1.6)
		}
		b.text(b.left, y+b.size, b.size, no)
		pos := y
		for _, line := range a.lines {
			if line.answer {
				p.SetTextColor(0, 97, 94)
			} else {
				p.SetTextColor(31, 36, 41)
			}
			for _, v := range line.parts {
				x := b.left + 34 + v.x
				if v.img == nil {
					b.text(x, pos+(line.height+b.size*.68)/2, b.size, v.text)
					continue
				}
				holder, err := gopdf.ImageHolderByBytes(v.img)
				if err == nil {
					err = p.ImageByHolder(holder, x, pos+(line.height-v.h)/2, &gopdf.Rect{W: v.w, H: v.h})
				}
				if err != nil {
					b.err = err
					return
				}
			}
			pos += line.height
		}
		y += a.height + extra
	}
}
func (b *workbook) render(volumes ...*volume) ([]byte, error) {
	if err := b.init(); err != nil {
		return nil, err
	}
	offset := 0
	for i, v := range volumes {
		peer := ""
		if len(volumes) == 2 {
			peer = volumes[1-i].label
		}
		count := int((b.height - b.bottom - 135) / 23)
		offset += (len(v.toc) + count - 1) / count
		if err := b.drawVolume(v, offset, count, peer); err != nil {
			return nil, err
		}
		offset += len(v.pages)
	}
	return b.pdf.GetBytesPdfReturnErr()
}

func (b *workbook) drawVolume(v *volume, offset, count int, peer string) error {
	label := v.label
	p := b.pdf
	for i, c := range v.toc {
		if i%count == 0 {
			b.header(label)
			title := label + "目录"
			if i > 0 {
				title += "（续）"
			}
			b.text(b.width/2-28, 95, 14, title)
			if i == 0 {
				p.AddOutline(label + "目录")
			}
			if b.personal {
				b.text(b.left, b.height-30, 8, "题源 ERRRC/xingcezhenti · 仅供个人非商业学习，禁止二次分发。")
			}
		}
		y := 122 + float64(i%count)*23
		t := short(c.title, 28)
		b.text(b.left, y, 11, t)
		if b.err != nil {
			return b.err
		}
		w, err := p.MeasureTextWidth(t)
		if err != nil {
			return err
		}
		p.SetLineType("dotted")
		p.Line(b.left+w+6, y-2, b.width-b.left-32, y-2)
		p.SetLineType("solid")
		b.right(y, 11, strconv.Itoa(offset+c.start))
		p.AddInternalLink(strconv.Itoa(offset+c.start), b.left, y-13, b.width-2*b.left, 19)
	}
	for i, page := range v.pages {
		b.header(label)
		b.draw(offset+i+1, page, label, peer)
		if i == 0 || v.pages[i-1].blocks[0].section != page.blocks[0].section {
			p.AddOutline(fmt.Sprintf("%s · %02d  %s", label, page.blocks[0].no, short(page.blocks[0].section, 20)))
		}
		if b.err != nil {
			return b.err
		}
	}
	return b.err
}
