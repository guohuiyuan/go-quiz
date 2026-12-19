//go:build (linux || darwin) && !server

package main

import webview "github.com/Ghibranalj/webview_go"

func desktop(url string) {
	v := webview.New(false)
	defer v.Destroy()
	v.SetTitle("晴题 · Go Quiz")
	v.SetSize(1180, 820, webview.HintNone)
	v.Navigate(url)
	v.Run()
}
