//go:build !ios && !android

package main

import _ "modernc.org/sqlite"

const sqlDriver = "sqlite"
