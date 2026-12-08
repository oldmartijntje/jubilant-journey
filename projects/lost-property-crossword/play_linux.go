//go:build linux

package main

import (
	"errors"
	"os"
	"os/signal"
	"syscall"
	"unsafe"
)

func getTermios(fd int) (*syscall.Termios, error) {
	t := &syscall.Termios{}
	if _, _, e := syscall.Syscall(syscall.SYS_IOCTL, uintptr(fd), syscall.TCGETS, uintptr(unsafe.Pointer(t))); e != 0 {
		return nil, e
	}
	return t, nil
}

func setTermios(fd int, t *syscall.Termios) error {
	if _, _, e := syscall.Syscall(syscall.SYS_IOCTL, uintptr(fd), syscall.TCSETS, uintptr(unsafe.Pointer(t))); e != 0 {
		return e
	}
	return nil
}

const (
	enterScreen = "\x1b[?1049h\x1b[?25l"
	leaveScreen = "\x1b[?25h\x1b[?1049l"
)

// withRawTerminal runs fn with the terminal in raw mode (no echo, no line
// buffering, Ctrl-C arrives as a key), and restores everything afterwards,
// also if a signal (SIGTERM, SIGHUP, or a stray SIGINT) turns up.
func withRawTerminal(fn func() error) error {
	fd := int(os.Stdin.Fd())
	old, err := getTermios(fd)
	if err != nil {
		return errors.New("--play needs a real terminal to sit at (try --print instead)")
	}
	raw := *old
	raw.Iflag &^= syscall.ICRNL | syscall.IXON | syscall.BRKINT | syscall.INPCK | syscall.ISTRIP
	raw.Lflag &^= syscall.ECHO | syscall.ICANON | syscall.ISIG | syscall.IEXTEN
	raw.Cc[syscall.VMIN], raw.Cc[syscall.VTIME] = 1, 0
	if err := setTermios(fd, &raw); err != nil {
		return err
	}
	restore := func() {
		os.Stdout.WriteString(leaveScreen)
		setTermios(fd, old)
	}
	sigs := make(chan os.Signal, 1)
	signal.Notify(sigs, syscall.SIGINT, syscall.SIGTERM, syscall.SIGHUP)
	done := make(chan struct{})
	go func() {
		select {
		case <-sigs:
			restore()
			os.Exit(130)
		case <-done:
		}
	}()
	defer func() {
		close(done)
		signal.Stop(sigs)
		restore()
	}()
	os.Stdout.WriteString(enterScreen)
	return fn()
}
