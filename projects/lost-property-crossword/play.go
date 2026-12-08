package main

import (
	"fmt"
	"io"
	"os"
	"strings"
)

// The --play mode: fill the crossword in, live. The terminal is put into raw
// mode by play_linux.go; everything here just reads bytes and writes ANSI, so
// the tests can play a whole game through a strings.Reader.

type keyKind int

const (
	kNone keyKind = iota
	kLetter
	kUp
	kDown
	kLeft
	kRight
	kBackspace
	kToggle
	kCheck
	kReveal
	kQuit
)

type key struct {
	kind keyKind
	ch   byte
}

// parseKeys turns one read's worth of bytes into keys.
func parseKeys(b []byte) []key {
	var ks []key
	for i := 0; i < len(b); i++ {
		ch := b[i]
		switch {
		case ch == 0x1b:
			if i+2 < len(b) && (b[i+1] == '[' || b[i+1] == 'O') {
				arrows := map[byte]keyKind{'A': kUp, 'B': kDown, 'C': kRight, 'D': kLeft}
				if k, ok := arrows[b[i+2]]; ok {
					ks = append(ks, key{kind: k})
				}
				i += 2
				// swallow the rest of longer sequences (F-keys, Delete...)
				for i < len(b) && (b[i] < 0x40 || b[i] > 0x7e) {
					i++
				}
				continue
			}
			if i+1 >= len(b) {
				ks = append(ks, key{kind: kQuit}) // a lone Escape
			}
		case ch == 3 || ch == 17 || ch == 4 || ch == 'q': // Ctrl-C, Ctrl-Q, Ctrl-D, q
			ks = append(ks, key{kind: kQuit})
		case ch >= 'a' && ch <= 'z':
			ks = append(ks, key{kind: kLetter, ch: ch - 'a' + 'A'})
		case ch >= 'A' && ch <= 'Z': // Shift-Q is how you write a Q (q quits)
			ks = append(ks, key{kind: kLetter, ch: ch})
		case ch == 127 || ch == 8:
			ks = append(ks, key{kind: kBackspace})
		case ch == ' ' || ch == '\t':
			ks = append(ks, key{kind: kToggle})
		case ch == '\r' || ch == '\n':
			ks = append(ks, key{kind: kCheck})
		case ch == '?':
			ks = append(ks, key{kind: kReveal})
		}
	}
	return ks
}

type game struct {
	g       *Grid
	fill    [][]byte
	r, c    int
	dir     Dir
	checked bool
	reveals int
	msg     string
	colour  bool
}

func newGame(g *Grid, colour bool) *game {
	gm := &game{g: g, fill: make([][]byte, g.H), colour: colour}
	for r := range gm.fill {
		gm.fill[r] = make([]byte, g.W)
	}
	first := g.Words[0]
	gm.r, gm.c, gm.dir = first.Row, first.Col, first.Dir
	gm.msg = "Mrs Quireworth slides the puzzle across the desk. \"Pencil only, please.\""
	return gm
}

// word is the placement through the cursor in the current direction, if any.
func (gm *game) word(d Dir) (Placement, bool) {
	for _, p := range gm.g.Words {
		if p.Dir != d {
			continue
		}
		dr, dc := step(d)
		for i := range p.Answer {
			if p.Row+dr*i == gm.r && p.Col+dc*i == gm.c {
				return p, true
			}
		}
	}
	return Placement{}, false
}

// fixDir makes sure the direction has a word under the cursor.
func (gm *game) fixDir() {
	if _, ok := gm.word(gm.dir); !ok {
		gm.dir = 1 - gm.dir
	}
}

// move steps over blocked squares to the next letter square, if there is one.
func (gm *game) move(dr, dc int) {
	for r, c := gm.r+dr, gm.c+dc; r >= 0 && c >= 0 && r < gm.g.H && c < gm.g.W; r, c = r+dr, c+dc {
		if gm.g.Cells[r][c] != 0 {
			gm.r, gm.c = r, c
			return
		}
	}
}

func (gm *game) solved() bool {
	for r := range gm.fill {
		for c := range gm.fill[r] {
			if gm.g.Cells[r][c] != 0 && gm.fill[r][c] != gm.g.Cells[r][c] {
				return false
			}
		}
	}
	return true
}

// handle applies one key; it returns false when it's time to go.
func (gm *game) handle(k key) bool {
	gm.msg = ""
	dr, dc := step(gm.dir)
	switch k.kind {
	case kQuit:
		return false
	case kUp, kDown, kLeft, kRight:
		mv := map[keyKind][2]int{kUp: {-1, 0}, kDown: {1, 0}, kLeft: {0, -1}, kRight: {0, 1}}[k.kind]
		gm.move(mv[0], mv[1])
		want := Across
		if mv[0] != 0 {
			want = Down
		}
		if _, ok := gm.word(want); ok {
			gm.dir = want
		}
	case kToggle:
		if _, ok := gm.word(1 - gm.dir); ok {
			gm.dir = 1 - gm.dir
		}
	case kLetter:
		gm.fill[gm.r][gm.c] = k.ch
		if gm.g.At(gm.r+dr, gm.c+dc) != 0 {
			gm.r, gm.c = gm.r+dr, gm.c+dc
		}
	case kBackspace:
		if gm.fill[gm.r][gm.c] == 0 && gm.g.At(gm.r-dr, gm.c-dc) != 0 {
			gm.r, gm.c = gm.r-dr, gm.c-dc
		}
		gm.fill[gm.r][gm.c] = 0
	case kCheck:
		gm.checked = !gm.checked
		if gm.checked {
			gm.msg = "Mrs Quireworth runs a finger down the ledger. Wrong letters are " + map[bool]string{true: "in red.", false: "in lowercase."}[gm.colour]
		}
	case kReveal:
		gm.fill[gm.r][gm.c] = gm.g.Cells[gm.r][gm.c]
		gm.reveals++
		gm.msg = fmt.Sprintf("Mrs Quireworth tuts and pencils in a %c. (%d tut%s so far.)", gm.g.Cells[gm.r][gm.c], gm.reveals, map[bool]string{true: "", false: "s"}[gm.reveals == 1])
	}
	gm.fixDir()
	if gm.solved() {
		gm.msg = "SOLVED! Every item is reunited with its owner. Gerald honks once, approvingly. (q to leave)"
	}
	return true
}

func (gm *game) draw(seed int64) string {
	p := Paint{on: gm.colour}
	var b strings.Builder
	b.WriteString("\x1b[H\x1b[2J")
	b.WriteString(p.bold("THE LOST PROPERTY CROSSWORD") + p.dim(fmt.Sprintf("  · seed %d", seed)) + "\r\n\r\n")
	cur, _ := gm.word(gm.dir)
	inCur := func(r, c int) bool {
		dr, dc := step(cur.Dir)
		for i := range cur.Answer {
			if cur.Row+dr*i == r && cur.Col+dc*i == c {
				return true
			}
		}
		return false
	}
	for r := 0; r < gm.g.H; r++ {
		b.WriteString("  ")
		for c := 0; c < gm.g.W; c++ {
			if gm.g.Cells[r][c] == 0 {
				b.WriteString(p.dim(" # "))
				continue
			}
			ch, wrong := byte('.'), false
			if f := gm.fill[r][c]; f != 0 {
				ch = f
				wrong = gm.checked && f != gm.g.Cells[r][c]
				if wrong && !gm.colour {
					ch = ch - 'A' + 'a'
				}
			}
			cell := " " + string(ch) + " "
			switch {
			case r == gm.r && c == gm.c && gm.colour:
				cell = "\x1b[7m" + cell + "\x1b[0m"
			case r == gm.r && c == gm.c:
				cell = "[" + string(ch) + "]"
			case wrong:
				cell = p.wrap("31;1", cell)
			case inCur(r, c):
				cell = p.cyan(cell)
			}
			b.WriteString(cell)
		}
		b.WriteString("\r\n")
	}
	b.WriteString("\r\n")
	b.WriteString(fmt.Sprintf("  %s %s: %s (%d)\r\n", p.yellow(fmt.Sprint(cur.Number)), cur.Dir, cur.Clue, len(cur.Answer)))
	b.WriteString("\r\n  " + gm.msg + "\r\n\r\n")
	b.WriteString(p.dim("  arrows move · type letters (Shift-Q for Q) · Space turns · Backspace rubs out") + "\r\n")
	b.WriteString(p.dim("  Enter checks · ? asks Mrs Quireworth · q, Esc or Ctrl-C leaves") + "\r\n")
	return b.String()
}

// playLoop runs the game over any reader and writer.
func playLoop(g *Grid, seed int64, in io.Reader, out io.Writer, colour bool) (*game, error) {
	gm := newGame(g, colour)
	io.WriteString(out, gm.draw(seed))
	buf := make([]byte, 64)
	for {
		n, err := in.Read(buf)
		for _, k := range parseKeys(buf[:n]) {
			if !gm.handle(k) {
				return gm, nil
			}
		}
		if n > 0 {
			io.WriteString(out, gm.draw(seed))
		}
		if err == io.EOF {
			return gm, nil
		}
		if err != nil {
			return gm, err
		}
	}
}

// Play is --play: raw terminal, alternate screen, cursor hidden, and all of
// it put back on the way out, however you leave.
func Play(g *Grid, seed int64) error {
	colour := os.Getenv("NO_COLOR") == "" && os.Getenv("TERM") != "dumb"
	var gm *game
	err := withRawTerminal(func() error {
		var err error
		gm, err = playLoop(g, seed, os.Stdin, os.Stdout, colour)
		return err
	})
	if err != nil {
		return err
	}
	if gm.solved() {
		fmt.Println("You solved the Lost Property Crossword. Mrs Quireworth stamps your card.")
	} else {
		fmt.Println("You left the crossword on the desk. It will be kept for 30 days.")
	}
	return nil
}
