package main

import (
	"bytes"
	"os"
	"os/exec"
	"path/filepath"
	"strings"
	"testing"
	"time"
)

func TestSameSeedSamePuzzle(t *testing.T) {
	a := Render(Build(Pool, 143, DefaultOptions), 143, true, Paint{})
	b := Render(Build(Pool, 143, DefaultOptions), 143, true, Paint{})
	if a != b {
		t.Fatal("seed 143 gave two different puzzles")
	}
	c := Render(Build(Pool, 144, DefaultOptions), 144, true, Paint{})
	if a == c {
		t.Error("seeds 143 and 144 gave the same puzzle")
	}
}

func TestDailySeed(t *testing.T) {
	n, err := pickSeed("", time.Date(2026, 12, 8, 23, 0, 0, 0, time.UTC))
	if err != nil || n != 20261208 {
		t.Errorf("got %d, %v", n, err)
	}
	if _, err := pickSeed("soup", time.Now()); err == nil {
		t.Error("--seed soup was accepted; Mayor Mittens would not approve")
	}
}

func TestRenderPlain(t *testing.T) {
	g := Build(Pool, 1, DefaultOptions)
	out := Render(g, 1, false, Paint{})
	if strings.Contains(out, "\x1b") {
		t.Error("plain output has escape codes in it")
	}
	for _, w := range g.Words {
		if !strings.Contains(out, w.Clue+" (") {
			t.Errorf("clue for %s missing", w.Answer)
		}
	}
	// the empty grid gives nothing away: no answer letters in the grid lines
	for _, line := range strings.Split(out, "\n") {
		if strings.HasPrefix(line, "|") && strings.Trim(line, "|#0123456789 ") != "" {
			t.Errorf("the empty grid shows letters: %q", line)
		}
	}
	solved := Render(g, 1, true, Paint{})
	for _, w := range g.Words {
		if w.Dir == Across {
			var row []string
			for _, ch := range w.Answer {
				row = append(row, " "+string(ch)+" ")
			}
			if !strings.Contains(solved, strings.Join(row, "|")) {
				t.Errorf("solved grid doesn't spell %s", w.Answer)
			}
		}
	}
}

// The Basement runs --print with no stdin and NO_COLOR set, and wants it fast.
func TestPrintModeAsTheBasementRunsIt(t *testing.T) {
	if testing.Short() {
		t.Skip("builds a binary")
	}
	bin := filepath.Join(t.TempDir(), "lpc")
	if out, err := exec.Command("go", "build", "-o", bin, ".").CombinedOutput(); err != nil {
		t.Fatalf("build: %v\n%s", err, out)
	}
	cmd := exec.Command(bin, "--print")
	cmd.Env = append(os.Environ(), "NO_COLOR=1")
	cmd.Stdin = nil // /dev/null
	start := time.Now()
	out, err := cmd.Output()
	if err != nil {
		t.Fatal(err)
	}
	if d := time.Since(start); d > 10*time.Second {
		t.Errorf("--print took %v", d)
	}
	if bytes.Contains(out, []byte("\x1b")) {
		t.Error("NO_COLOR output has escape codes")
	}
	if !bytes.Contains(out, []byte("ACROSS")) || !bytes.Contains(out, []byte("DOWN")) {
		t.Errorf("no clues in:\n%s", out)
	}
	if err := exec.Command(bin, "--play").Run(); err == nil {
		t.Error("--play without a terminal should refuse politely, with a non-zero exit")
	}
	if err := exec.Command(bin, "--seed", "kale").Run(); err == nil {
		t.Error("--seed kale should be refused")
	}
}

func TestParseKeys(t *testing.T) {
	ks := parseKeys([]byte("a\x1b[A\x1b[DQ\x7f \r?q\x03"))
	want := []keyKind{kLetter, kUp, kLeft, kLetter, kBackspace, kToggle, kCheck, kReveal, kQuit, kQuit}
	if len(ks) != len(want) {
		t.Fatalf("got %d keys, want %d: %+v", len(ks), len(want), ks)
	}
	for i := range want {
		if ks[i].kind != want[i] {
			t.Errorf("key %d: got %v, want %v", i, ks[i].kind, want[i])
		}
	}
	if ks[0].ch != 'A' || ks[3].ch != 'Q' {
		t.Error("letters should come out uppercase, and Shift-Q should be a Q")
	}
	if k := parseKeys([]byte{0x1b}); len(k) != 1 || k[0].kind != kQuit {
		t.Error("a lone Escape should quit")
	}
}

// Play a whole game through a pipe: type every answer, check it's solved, quit.
func TestPlayThrough(t *testing.T) {
	g := Build(Pool, 20261208, DefaultOptions)
	gm := newGame(g, false)
	for _, w := range g.Words {
		gm.r, gm.c, gm.dir = w.Row, w.Col, w.Dir
		for _, k := range parseKeys([]byte(w.Answer)) { // capitals, so Q is a Q and not a quit
			gm.handle(k)
		}
	}
	if !gm.solved() {
		t.Fatalf("typed every answer but it isn't solved:\n%s", gm.draw(1))
	}
	if !strings.Contains(gm.draw(1), "SOLVED") {
		t.Error("no SOLVED message")
	}

	// and the loop itself: a few keys, then q, through a reader
	var out bytes.Buffer
	gm2, err := playLoop(g, 1, strings.NewReader("abc\x7f\x1b[B q"), &out, false)
	if err != nil {
		t.Fatal(err)
	}
	if gm2.solved() || !strings.Contains(out.String(), "Pencil only") {
		t.Error("playLoop didn't behave")
	}
	if strings.Contains(out.String(), "\x1b[7m") {
		t.Error("no-colour play shouldn't use reverse video")
	}
}
