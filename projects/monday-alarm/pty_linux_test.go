//go:build linux

package main

import (
	"bytes"
	"fmt"
	"os"
	"os/exec"
	"strings"
	"sync"
	"syscall"
	"testing"
	"time"
	"unsafe"
)

// A pseudo-terminal, opened by hand (no packages): the clock plays on the
// slave end, and the test is the visitor at the master end.

type pty struct {
	master, slave *os.File
	mu            sync.Mutex
	out           bytes.Buffer
	done          chan struct{}
}

func openPty(t *testing.T, w, h int) *pty {
	t.Helper()
	m, err := os.OpenFile("/dev/ptmx", os.O_RDWR|syscall.O_NOCTTY, 0)
	if err != nil {
		t.Skipf("no pseudo-terminals here: %v", err)
	}
	unlock := int32(0)
	if _, _, e := syscall.Syscall(syscall.SYS_IOCTL, m.Fd(), syscall.TIOCSPTLCK, uintptr(unsafe.Pointer(&unlock))); e != 0 {
		t.Skipf("unlockpt: %v", e)
	}
	var n uint32
	if _, _, e := syscall.Syscall(syscall.SYS_IOCTL, m.Fd(), syscall.TIOCGPTN, uintptr(unsafe.Pointer(&n))); e != 0 {
		t.Skipf("ptsname: %v", e)
	}
	s, err := os.OpenFile(fmt.Sprintf("/dev/pts/%d", n), os.O_RDWR|syscall.O_NOCTTY, 0)
	if err != nil {
		t.Skipf("open pts: %v", err)
	}
	ws := struct{ Row, Col, X, Y uint16 }{uint16(h), uint16(w), 0, 0}
	syscall.Syscall(syscall.SYS_IOCTL, s.Fd(), syscall.TIOCSWINSZ, uintptr(unsafe.Pointer(&ws)))
	p := &pty{master: m, slave: s, done: make(chan struct{})}
	go func() {
		defer close(p.done)
		buf := make([]byte, 4096)
		for {
			n, err := m.Read(buf)
			p.mu.Lock()
			p.out.Write(buf[:n])
			p.mu.Unlock()
			if err != nil {
				return
			}
		}
	}()
	t.Cleanup(func() { s.Close(); m.Close() })
	return p
}

func (p *pty) output() string {
	p.mu.Lock()
	defer p.mu.Unlock()
	return p.out.String()
}

func (p *pty) waitFor(t *testing.T, s string) {
	t.Helper()
	deadline := time.Now().Add(5 * time.Second)
	for !strings.Contains(p.output(), s) {
		if time.Now().After(deadline) {
			out := p.output()
			t.Fatalf("never saw %q in ...%q", s, out[max(0, len(out)-1500):])
		}
		time.Sleep(5 * time.Millisecond)
	}
}

func (p *pty) send(s string) {
	p.master.WriteString(s)
	time.Sleep(15 * time.Millisecond) // one burst at a time, as a hand would
}

func sameTermios(t *testing.T, f *os.File, want *syscall.Termios) {
	t.Helper()
	got, err := getTermios(f.Fd())
	if err != nil {
		t.Fatal(err)
	}
	if *got != *want {
		t.Fatalf("terminal not restored:\n got %+v\nwant %+v", got, want)
	}
}

func checkRestoredOutput(t *testing.T, out string) {
	t.Helper()
	if !strings.Contains(out, enterTUI) {
		t.Error("never turned the mouse on")
	}
	if !strings.HasSuffix(out, leaveTUI) && !strings.Contains(out, leaveTUI) {
		t.Error("never turned the mouse off")
	}
	if strings.LastIndex(out, "\x1b[?1000h") > strings.LastIndex(out, "\x1b[?1000l") {
		t.Error("mouse reporting left on")
	}
	if strings.ContainsRune(out, '\a') {
		t.Error("the bell rang")
	}
}

func sgr(b, x, y int, final byte) string { return fmt.Sprintf("\x1b[<%d;%d;%d%c", b, x, y, final) }

func TestAMorningInAPseudoTerminal(t *testing.T) {
	p := openPty(t, 80, 24)
	before, _ := getTermios(p.slave.Fd())
	u := NewUI(false, 80, 24) // the same layout, to know where to click
	snooze := find(t, u, "button", "Snooze", 0)
	knob := find(t, u, "lever", "", 0)
	byte3 := find(t, u, "byte", "", 2)

	type result struct {
		m   *Morning
		err error
	}
	res := make(chan result, 1)
	go func() {
		m, err := RunTUI(p.slave, p.slave, false)
		res <- result{m, err}
	}()
	p.waitFor(t, "\x1b[?1006h")
	during, _ := getTermios(p.slave.Fd())
	if during.Lflag&syscall.ECHO != 0 || during.Lflag&syscall.ICANON != 0 {
		t.Error("not raw while playing")
	}
	p.send(sgr(0, snooze.X0+2, snooze.Y, 'M') + sgr(0, snooze.X0+2, snooze.Y, 'm')) // click Snooze
	p.send(sgr(0, knob.X0+1, knob.Y, 'M'))                                          // grab the lever
	p.send(sgr(32, knob.X0+1, knob.Y+1, 'M'))                                       // drag
	p.send(sgr(32, knob.X0+1, knob.Y+3, 'M'))
	p.send(sgr(0, knob.X0+1, knob.Y+3, 'm')) // let go at the bottom: snooze
	p.send(sgr(0, 300, 2, 'M'))              // off the edge
	p.send("\x1b[<0;99999999999;5M")         // nonsense
	p.send(sgr(0, byte3.X0, byte3.Y, 'M'))   // squint
	p.send(sgr(65, byte3.X0, byte3.Y, 'M'))  // wheel along
	p.waitFor(t, "Squinting at byte 4 of 56")
	p.send("t")
	p.waitFor(t, "A-Z = 65-90")
	p.send("u")
	p.send("nnn")
	p.send("q")
	select {
	case r := <-res:
		if r.err != nil {
			t.Fatal(r.err)
		}
		m := r.m
		if m.Pressed != 2 || !m.Paid || !m.Up || !m.Done || m.Left != 0 {
			t.Fatalf("the morning went differently: %+v", m)
		}
	case <-time.After(5 * time.Second):
		t.Fatal("the clock never let go")
	}
	sameTermios(t, p.slave, before)
	time.Sleep(20 * time.Millisecond)
	checkRestoredOutput(t, p.output())
}

func TestAPanicGivesTheTerminalBack(t *testing.T) {
	p := openPty(t, 80, 24)
	before, _ := getTermios(p.slave.Fd())
	panicOn = '!'
	defer func() { panicOn = 0 }()
	got := make(chan any, 1)
	go func() {
		defer func() { got <- recover() }()
		RunTUI(p.slave, p.slave, true)
	}()
	p.waitFor(t, "\x1b[?1006h")
	p.send("!")
	select {
	case v := <-got:
		if v == nil {
			t.Fatal("no panic")
		}
	case <-time.After(5 * time.Second):
		t.Fatal("no panic")
	}
	sameTermios(t, p.slave, before)
	time.Sleep(20 * time.Millisecond)
	checkRestoredOutput(t, p.output())
}

// The clock as its own process, for the signal tests: the test binary runs
// main() when asked to.
func TestMain(m *testing.M) {
	if os.Getenv("MONDAY_ALARM_CHILD") == "1" {
		os.Args = []string{"monday-alarm"}
		main()
		os.Exit(0)
	}
	os.Exit(m.Run())
}

func runChild(t *testing.T, poke func(p *pty, c *exec.Cmd)) (*pty, error) {
	p := openPty(t, 80, 24)
	before, _ := getTermios(p.slave.Fd())
	exe, _ := os.Executable()
	c := exec.Command(exe)
	c.Env = append(os.Environ(), "MONDAY_ALARM_CHILD=1", "TERM=xterm-256color", "NO_COLOR=1")
	c.Stdin, c.Stdout, c.Stderr = p.slave, p.slave, p.slave
	if err := c.Start(); err != nil {
		t.Fatal(err)
	}
	p.waitFor(t, "\x1b[?1006h")
	poke(p, c)
	done := make(chan error, 1)
	go func() { done <- c.Wait() }()
	var err error
	select {
	case err = <-done:
	case <-time.After(5 * time.Second):
		c.Process.Kill()
		t.Fatal("the clock did not stop")
	}
	sameTermios(t, p.slave, before)
	time.Sleep(20 * time.Millisecond)
	checkRestoredOutput(t, p.output())
	return p, err
}

func TestSIGTERMGivesTheTerminalBack(t *testing.T) {
	_, err := runChild(t, func(p *pty, c *exec.Cmd) { c.Process.Signal(syscall.SIGTERM) })
	if ee, ok := err.(*exec.ExitError); !ok || ee.ExitCode() != 128+15 {
		t.Fatalf("exit: %v", err)
	}
}

func TestCtrlCGivesTheTerminalBack(t *testing.T) {
	p, err := runChild(t, func(p *pty, c *exec.Cmd) { p.send("\x03") })
	if err != nil {
		t.Fatalf("exit: %v", err)
	}
	p.waitFor(t, "You left the clock ringing (silently).")
}
