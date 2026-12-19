//go:build !server

package main

import (
	"testing"
	"unsafe"

	"golang.org/x/sys/windows"
)

// Check the linked test executable as well as the source. Rebuilding the
// icon resources without the GUI manifest used to disable DPI awareness.
func TestWindowsDPIAwareness(t *testing.T) {
	proc := windows.NewLazySystemDLL("shcore.dll").NewProc("GetProcessDpiAwareness")
	if err := proc.Find(); err != nil {
		t.Skip("GetProcessDpiAwareness unavailable")
	}
	var awareness uint32
	status, _, _ := proc.Call(0, uintptr(unsafe.Pointer(&awareness)))
	if status != 0 || awareness == 0 {
		t.Fatalf("DPI awareness missing, status=%#x awareness=%d", status, awareness)
	}
}

func TestInitialSize(t *testing.T) {
	for _, c := range []struct{ dpi, screenW, screenH, w, h uint }{
		{96, 1920, 1040, 1180, 820},
		{120, 1920, 1040, 1475, 1000},
		{144, 2560, 1528, 1770, 1230},
		{192, 3840, 2064, 2360, 1640},
		{144, 1366, 720, 1318, 672},
		{96, 0, 0, 1180, 820},
	} {
		if w, h := initialSize(c.dpi, c.screenW, c.screenH); w != c.w || h != c.h {
			t.Errorf("DPI %d: got %dx%d, want %dx%d", c.dpi, w, h, c.w, c.h)
		}
	}
}
