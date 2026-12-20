//go:build bundled

package main

import (
	"embed"
	"fmt"
	"io/fs"
	"strings"
)

//go:embed banks/*.*
var builtins embed.FS

func (s store) seed() error {
	return s.seedFrom(builtins)
}

func (s store) seedFrom(files fs.FS) error {
	entries, err := fs.ReadDir(files, "banks")
	if err != nil {
		return err
	}
	n := 0
	for _, entry := range entries {
		name := entry.Name()
		if name == "README.md" {
			continue
		}
		id, isJSON := strings.CutSuffix(name, ".json")
		if !isJSON {
			id, _ = strings.CutSuffix(name, ".zip")
		}
		if entry.IsDir() || !slug.MatchString(id) || (isJSON && id == personal) || (!isJSON && name != id+".zip") {
			return fmt.Errorf("不支持的内置文件 banks/%s，请使用 <题库ID>.json 或 <题库ID>.zip", name)
		}
		if err := s.seedFile(files, name, id); err != nil {
			return fmt.Errorf("banks/%s: %w", name, err)
		}
		n++
	}
	if n == 0 {
		return fmt.Errorf("请先将题库放入 banks/，或取消 bundled 构建标签")
	}
	return nil
}

func (s store) seedFile(files fs.FS, name, id string) error {
	var exists bool
	if err := s.QueryRow("SELECT EXISTS(SELECT 1 FROM banks WHERE id=?)", id).Scan(&exists); err != nil {
		return err
	}
	if exists && id != personal {
		return nil
	}
	raw, err := fs.ReadFile(files, "banks/"+name)
	if err != nil {
		return err
	}
	if exists {
		return s.syncBundledRatings(raw)
	}
	b, assets, err := decode(raw)
	if err != nil {
		return err
	}
	if b.ID != id {
		return fmt.Errorf("题库 ID %q 与文件名不一致", b.ID)
	}
	_, err = s.saveBank(b, assets, &bankOption{Status: "builtin"})
	return err
}
