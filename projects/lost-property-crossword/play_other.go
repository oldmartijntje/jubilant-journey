//go:build !linux

package main

import "errors"

func withRawTerminal(fn func() error) error {
	return errors.New("--play only knows Linux terminals so far (try --print instead)")
}
