//go:build !server

package main

import (
	webview "github.com/jchv/go-webview2"
	"log"
	"runtime"
)

func init() { runtime.LockOSThread() }
func desktop(url string) {
	v := webview.NewWithOptions(webview.WebViewOptions{AutoFocus: true, WindowOptions: webview.WindowOptions{Title: "晴题 · Go Quiz", Width: 1180, Height: 820, Center: true}})
	if v == nil {
		log.Fatal("WebView2 初始化失败")
	}
	defer v.Destroy()
	v.Navigate(url)
	v.Run()
}
