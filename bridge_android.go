package main

/*
#include <jni.h>
#include <stdlib.h>
static const char* utf(JNIEnv *e,jstring s){return (*e)->GetStringUTFChars(e,s,NULL);}
static void releaseUTF(JNIEnv *e,jstring s,const char *p){(*e)->ReleaseStringUTFChars(e,s,p);}
static jstring result(JNIEnv *e,char *p){return (*e)->NewStringUTF(e,p);}
*/
import "C"
import (
	"runtime"
	"unsafe"
)

//export Java_com_guohuiyuan_goquiz_MainActivity_start
func Java_com_guohuiyuan_goquiz_MainActivity_start(env *C.JNIEnv, obj C.jobject, path C.jstring) C.jstring {
	runtime.LockOSThread()
	defer runtime.UnlockOSThread()
	ptr := C.utf(env, path)
	dir := C.GoString(ptr)
	C.releaseUTF(env, path, ptr)
	url := C.CString(startMobile(dir))
	defer C.free(unsafe.Pointer(url))
	return C.result(env, url)
}
