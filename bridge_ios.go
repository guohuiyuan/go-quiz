package main

import "C"

//export QuizStart
func QuizStart(dir *C.char) *C.char {
	return C.CString(startMobile(C.GoString(dir)))
}
