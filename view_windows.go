//go:build !server

package main

import (
	webview "github.com/jchv/go-webview2"
	"golang.org/x/sys/windows"
	"log"
	"os"
	"runtime"
	"unsafe"
)

func init() {
	runtime.LockOSThread()
	reportListeningTemplate = func(filename string, err error) {
		// Explorer launches the GUI executable without a console.
		if _, e := os.Stdout.Stat(); e == nil {
			return
		}
		caption := "知晴 · 听力模板"
		message := "已生成含录音的 Excel，请从第 4 行开始填题。\n\n" + filename
		style := uint32(windows.MB_ICONINFORMATION)
		if err != nil {
			message = "生成听力模板失败。\n\n" + err.Error()
			style = windows.MB_ICONERROR
		}
		body, _ := windows.UTF16PtrFromString(message)
		title, _ := windows.UTF16PtrFromString(caption)
		_, _ = windows.MessageBox(0, body, title, style)
	}
}

// WebView2 window dimensions are physical pixels. Keep the original logical
// size at higher display scales, leaving space for the taskbar on small screens.
func initialSize(dpi, workWidth, workHeight uint) (uint, uint) {
	fit := func(logical, available uint) uint {
		size := (logical*dpi + 48) / 96
		margin := 32 * dpi / 96
		if available > margin {
			return min(size, available-margin)
		}
		return size
	}
	return fit(1180, workWidth), fit(820, workHeight)
}

func desktop(url string) {
	appID, _ := windows.UTF16PtrFromString("Guohuiyuan.GoQuiz")
	hr, _, _ := windows.NewLazySystemDLL("shell32.dll").NewProc("SetCurrentProcessExplicitAppUserModelID").Call(uintptr(unsafe.Pointer(appID)))
	if int32(hr) < 0 {
		log.Printf("设置任务栏应用标识失败 (HRESULT %#x)", uint32(hr))
	}
	user := windows.NewLazySystemDLL("user32.dll")
	dpi := uint(96)
	if proc := user.NewProc("GetDpiForSystem"); proc.Find() == nil {
		if value, _, _ := proc.Call(); value != 0 {
			dpi = uint(value)
		}
	}
	var work windows.Rect
	const spiGetWorkArea = 0x0030
	if ok, _, err := user.NewProc("SystemParametersInfoW").Call(spiGetWorkArea, 0, uintptr(unsafe.Pointer(&work)), 0); ok == 0 {
		log.Printf("读取屏幕工作区失败，使用默认窗口尺寸: %v", err)
		work = windows.Rect{}
	}
	width, height := initialSize(dpi, uint(work.Right-work.Left), uint(work.Bottom-work.Top))
	v := webview.NewWithOptions(webview.WebViewOptions{AutoFocus: true, WindowOptions: webview.WindowOptions{Title: "知晴 · Go Quiz", Width: width, Height: height, Center: true, IconId: 1}})
	if v == nil {
		log.Fatal("WebView2 初始化失败")
	}
	defer v.Destroy()
	// Explicit window icons take priority over the shared WebView class icon.
	var module windows.Handle
	if windows.GetModuleHandleEx(0, nil, &module) == nil {
		for kind, metric := range []uintptr{49, 11} { // SM_CXSMICON, SM_CXICON
			size, _, _ := user.NewProc("GetSystemMetrics").Call(metric)
			icon, _, _ := user.NewProc("LoadImageW").Call(uintptr(module), 1, 1, size, size, 0x8000)
			if icon != 0 {
				// WM_SETICON returns the previous icon, which may legitimately be null.
				_, _, _ = user.NewProc("SendMessageW").Call(uintptr(v.Window()), 0x80, uintptr(kind), icon)
			}
		}
	}
	v.Navigate(url)
	v.Run()
}
