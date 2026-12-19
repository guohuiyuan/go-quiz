//go:build !server

package main

import (
	webview "github.com/jchv/go-webview2"
	"golang.org/x/sys/windows"
	"log"
	"runtime"
	"unsafe"
)

func init() { runtime.LockOSThread() }
func desktop(url string) {
	appID, _ := windows.UTF16PtrFromString("Guohuiyuan.GoQuiz")
	windows.NewLazySystemDLL("shell32.dll").NewProc("SetCurrentProcessExplicitAppUserModelID").Call(uintptr(unsafe.Pointer(appID)))
	v := webview.NewWithOptions(webview.WebViewOptions{AutoFocus: true, WindowOptions: webview.WindowOptions{Title: "晴题 · Go Quiz", Width: 1180, Height: 820, Center: true, IconId: 1}})
	if v == nil {
		log.Fatal("WebView2 初始化失败")
	}
	defer v.Destroy()
	// Explicit window icons take priority over the shared WebView class icon.
	user := windows.NewLazySystemDLL("user32.dll")
	var module windows.Handle
	if windows.GetModuleHandleEx(0, nil, &module) == nil {
		for kind, size := range []uintptr{16, 32} {
			icon, _, _ := user.NewProc("LoadImageW").Call(uintptr(module), 1, 1, size, size, 0x8000)
			if icon != 0 {
				user.NewProc("SendMessageW").Call(uintptr(v.Window()), 0x80, uintptr(kind), icon)
			}
		}
	}
	v.Navigate(url)
	v.Run()
}
