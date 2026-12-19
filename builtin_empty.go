//go:build !bundled

package main

// Release builds never embed a local question bank.
func (s store) seed() error { return nil }
