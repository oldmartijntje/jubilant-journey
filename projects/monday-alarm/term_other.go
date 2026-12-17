//go:build !linux

package main

import (
	"errors"
	"os"
)

// Away from Linux the clock has no raw mode of its own, so it falls back to
// reader mode (isTerminal says no), which works anywhere.

func isTerminal(f *os.File) bool { return false }

const (
	enterTUI = ""
	leaveTUI = ""
)

func RunTUI(in, out *os.File, color bool) (*Morning, error) {
	return nil, errors.New("the clickable face needs Linux; try --reader")
}
