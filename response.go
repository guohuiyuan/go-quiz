package main

import (
	"database/sql"
	"encoding/json"
	"errors"
	"io"
	"log"
	"net/http"
)

// A response may already be partially written. Don't append a second HTTP error.
func writeBytes(w http.ResponseWriter, data []byte) {
	if _, err := w.Write(data); err != nil {
		log.Printf("发送响应失败: %v", err)
	}
}

func writeJSON(w http.ResponseWriter, value any) {
	w.Header().Set("Content-Type", "application/json")
	if err := json.NewEncoder(w).Encode(value); err != nil {
		log.Printf("发送 JSON 失败: %v", err)
	}
}

func closeAndLog(c io.Closer) {
	if err := c.Close(); err != nil {
		log.Printf("关闭 %T 失败: %v", c, err)
	}
}

func rollback(tx *sql.Tx) {
	if err := tx.Rollback(); err != nil && !errors.Is(err, sql.ErrTxDone) {
		log.Printf("回滚事务失败: %v", err)
	}
}
