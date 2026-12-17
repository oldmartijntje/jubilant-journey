//go:build linux

package main

import (
	"errors"
	"os"
	"os/signal"
	"sync"
	"syscall"
	"unsafe"
)

func getTermios(fd uintptr) (*syscall.Termios, error) {
	t := &syscall.Termios{}
	if _, _, e := syscall.Syscall(syscall.SYS_IOCTL, fd, syscall.TCGETS, uintptr(unsafe.Pointer(t))); e != 0 {
		return nil, e
	}
	return t, nil
}

func setTermios(fd uintptr, t *syscall.Termios) error {
	if _, _, e := syscall.Syscall(syscall.SYS_IOCTL, fd, syscall.TCSETS, uintptr(unsafe.Pointer(t))); e != 0 {
		return e
	}
	return nil
}

func isTerminal(f *os.File) bool {
	_, err := getTermios(f.Fd())
	return err == nil
}

func termSize(f *os.File) (w, h int) {
	var ws struct{ Row, Col, X, Y uint16 }
	if _, _, e := syscall.Syscall(syscall.SYS_IOCTL, f.Fd(), syscall.TIOCGWINSZ, uintptr(unsafe.Pointer(&ws))); e != 0 || ws.Col == 0 {
		return 80, 24
	}
	return int(ws.Col), int(ws.Row)
}

// The alternate screen, no cursor, and the mouse: clicks (1000), drags (1002),
// reported as SGR (1006) so columns past 223 still make sense. Never a bell.
const (
	enterTUI = "\x1b[?1049h\x1b[?25l\x1b[?1000h\x1b[?1002h\x1b[?1006h\x1b[2J"
	leaveTUI = "\x1b[?1006l\x1b[?1002l\x1b[?1000l\x1b[0m\x1b[?25h\x1b[?1049l"
)

// panicOn is for the tests: a key that makes the clock fall off the bedside table.
var panicOn rune

// RunTUI plays the morning on a real terminal and gives the terminal back
// exactly as it found it: on q, on Ctrl-C, on a signal, and on a panic.
func RunTUI(in, out *os.File, color bool) (m *Morning, err error) {
	fd := in.Fd()
	old, err := getTermios(fd)
	if err != nil {
		return nil, errors.New("the clock needs a real terminal (try --reader)")
	}
	raw := *old
	raw.Iflag &^= syscall.ICRNL | syscall.IXON | syscall.BRKINT | syscall.INPCK | syscall.ISTRIP
	raw.Lflag &^= syscall.ECHO | syscall.ICANON | syscall.ISIG | syscall.IEXTEN
	raw.Cc[syscall.VMIN], raw.Cc[syscall.VTIME] = 1, 0
	if err := setTermios(fd, &raw); err != nil {
		return nil, err
	}
	var once sync.Once
	restore := func() {
		once.Do(func() {
			out.WriteString(leaveTUI)
			setTermios(fd, old)
		})
	}
	sigs := make(chan os.Signal, 4)
	signal.Notify(sigs, syscall.SIGINT, syscall.SIGTERM, syscall.SIGHUP, syscall.SIGWINCH)
	defer signal.Stop(sigs)
	defer func() {
		if p := recover(); p != nil {
			restore()
			panic(p)
		}
		restore()
	}()
	out.WriteString(enterTUI)

	w, h := termSize(out)
	u := NewUI(color, w, h)
	draw := func() {
		c, _ := u.Frame()
		out.WriteString(c.ANSI())
	}
	draw()

	type chunk struct {
		b   []byte
		err error
	}
	reads := make(chan chunk)
	go func() {
		for {
			buf := make([]byte, 256)
			n, err := in.Read(buf)
			reads <- chunk{buf[:n], err}
			if err != nil {
				return
			}
		}
	}()
	var pending []byte
	for !u.Quit {
		select {
		case s := <-sigs:
			if s == syscall.SIGWINCH {
				u.W, u.H = termSize(out)
				out.WriteString("\x1b[2J")
				draw()
				continue
			}
			restore()
			code := 128 + int(s.(syscall.Signal))
			os.Exit(code)
		case ch := <-reads:
			if ch.err != nil && len(ch.b) == 0 {
				return u.M, nil // the terminal went away: nothing left to restore it for, but we do anyway
			}
			evs, rest := Parse(append(pending, ch.b...), true)
			pending = rest
			for _, ev := range evs {
				if panicOn != 0 && ev.Key == KRune && ev.Rune == panicOn {
					panic("the clock fell off the bedside table")
				}
				u.Handle(ev)
				if u.Quit {
					break
				}
			}
			draw()
		}
	}
	return u.M, nil
}
