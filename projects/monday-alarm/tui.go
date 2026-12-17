package main

import (
	"fmt"
	"strings"
)

// The face, drawn on a small canvas of cells, and what a click or a key does.
// Everything here is plain functions of the state, so the tests can look at a
// frame without a terminal.

const (
	MinW = 80
	MinH = 24
)

type UI struct {
	M        *Morning
	Cursor   int  // the byte being squinted at
	Squinted bool // a byte is lit up
	Focus    int  // which button Enter presses
	Lever    int  // 0 (up) .. 3 (all the way down: snooze)
	Dragging bool
	Quit     bool
	Color    bool
	W, H     int
	Note     string // what just happened, in words (never the clock's words)
}

func NewUI(color bool, w, h int) *UI {
	return &UI{M: NewMorning(), Color: color, W: w, H: h,
		Note: "It is Monday. The clock is ringing (silently). Click a byte to squint at it."}
}

type Hit struct {
	X0, X1, Y int // columns X0..X1 inclusive, 1-based
	Kind      string
	Index     int
	Label     string
}

type cell struct {
	ch   rune
	attr string
}

type canvas struct {
	w, h    int
	cells   [][]cell
	clipped bool // something did not fit (the tests want this false)
}

func newCanvas(w, h int) *canvas {
	c := &canvas{w: w, h: h, cells: make([][]cell, h)}
	for y := range c.cells {
		c.cells[y] = make([]cell, w)
		for x := range c.cells[y] {
			c.cells[y][x] = cell{ch: ' '}
		}
	}
	return c
}

// put writes s at 1-based (x, y), clipped to the canvas.
func (c *canvas) put(x, y int, s, attr string) {
	if y < 1 || y > c.h {
		c.clipped = true
		return
	}
	for _, r := range s {
		if x >= 1 && x <= c.w {
			c.cells[y-1][x-1] = cell{r, attr}
		} else {
			c.clipped = true
		}
		x++
	}
}

// Plain is the frame as text, no escapes, trailing spaces trimmed.
func (c *canvas) Plain() string {
	var rows []string
	for _, row := range c.cells {
		var sb strings.Builder
		for _, cl := range row {
			sb.WriteRune(cl.ch)
		}
		rows = append(rows, strings.TrimRight(sb.String(), " "))
	}
	return strings.Join(rows, "\n")
}

// ANSI is the frame for the terminal: home, every row, attributes as SGR.
func (c *canvas) ANSI() string {
	var sb strings.Builder
	sb.WriteString("\x1b[H")
	for y, row := range c.cells {
		cur := ""
		for _, cl := range row {
			if cl.attr != cur {
				sb.WriteString("\x1b[0m")
				if cl.attr != "" {
					sb.WriteString("\x1b[" + cl.attr + "m")
				}
				cur = cl.attr
			}
			sb.WriteRune(cl.ch)
		}
		sb.WriteString("\x1b[0m")
		if y < len(c.cells)-1 {
			sb.WriteString("\r\n")
		}
	}
	return sb.String()
}

// Attributes. Under NO_COLOR only bold, dim and reverse are left: no colours.
func (u *UI) a(colour, plain string) string {
	if u.Color {
		return colour
	}
	return plain
}

type layout struct {
	ox                  int // left margin
	faceY, leverX, levY int
	saysY, bytesY       int
	statusY, buttonsY   int
	helpY               int
}

func (u *UI) layout() layout {
	ox := 1 + (u.W-MinW)/2
	return layout{ox: ox, faceY: 3, leverX: ox + 56, levY: 4, saysY: 10, bytesY: 11,
		statusY: 19, buttonsY: 21, helpY: 23}
}

type button struct {
	label string
	act   func(u *UI)
}

func (u *UI) buttons() []button {
	var bs []button
	m := u.M
	if !m.Up {
		bs = append(bs, button{"Snooze", func(u *UI) { u.do(Snooze) }}, button{"Get up", func(u *UI) { u.do(GetUp) }})
	}
	if m.More() || (m.Up && !m.Done) {
		bs = append(bs, button{"Next", func(u *UI) { u.do(Next) }})
	}
	turn := "Turn over"
	if m.Back {
		turn = "Turn back"
	}
	bs = append(bs, button{turn, func(u *UI) { u.do(Turn) }}, button{"Quit", func(u *UI) { u.Quit = true }})
	return bs
}

func (u *UI) do(a Action) {
	before := u.M.Line()
	u.Note = u.M.Act(a)
	if u.M.Line() != before {
		u.Cursor, u.Squinted = 0, false
	}
	if n := len(u.buttons()); u.Focus >= n {
		u.Focus = n - 1
	}
}

// Frame draws the face and says where everything clickable is.
func (u *UI) Frame() (*canvas, []Hit) {
	c := newCanvas(u.W, u.H)
	if u.W < MinW || u.H < MinH {
		c.put(1, 1, "The Monday Alarm needs 80x24 or more.", "1")
		c.put(1, 2, fmt.Sprintf("This is %dx%d. Make it bigger,", u.W, u.H), "")
		c.put(1, 3, "or press q.", "")
		return c, nil
	}
	var hits []Hit
	L := u.layout()
	m := u.M
	lit, dark := u.a("1;31", "1"), u.a("2;31", "")
	c.put(L.ox, 1, "THE MONDAY ALARM", u.a("1;33", "1"))
	c.put(L.ox+17, 1, "· model DZ-7, 1987 · it can only say it in binary", u.a("2", ""))

	// The face: a binary clock, four LEDs a digit, 8 4 2 1 from the top.
	h, mi := m.Minute/60%24, m.Minute%60
	digits := []int{h / 10, h % 10, mi / 10, mi % 10}
	cols := []int{L.ox + 8, L.ox + 12, L.ox + 20, L.ox + 24}
	for row, weight := range []int{8, 4, 2, 1} {
		y := L.faceY + row
		c.put(L.ox+2, y, fmt.Sprintf("%d", weight), u.a("2", ""))
		c.put(L.ox+16, y, map[bool]string{true: "·", false: " "}[row == 1 || row == 2], "")
		for i, d := range digits {
			if BCD(d)[row] {
				c.put(cols[i], y, "●", lit)
			} else {
				c.put(cols[i], y, "○", dark)
			}
		}
	}
	c.put(cols[0], L.faceY+4, "h", u.a("2", ""))
	c.put(cols[1], L.faceY+4, "h", u.a("2", ""))
	c.put(cols[2], L.faceY+4, "m", u.a("2", ""))
	c.put(cols[3], L.faceY+4, "m", u.a("2", ""))

	// Snoozes left, also in binary: two LEDs.
	c.put(L.ox+32, L.faceY+1, "SNOOZES LEFT", u.a("2", ""))
	for i, on := range []bool{m.Left&2 != 0, m.Left&1 != 0} {
		if on {
			c.put(L.ox+34+i*4, L.faceY+2, "●", u.a("1;32", "1"))
		} else {
			c.put(L.ox+34+i*4, L.faceY+2, "○", u.a("2;32", ""))
		}
	}
	c.put(L.ox+34, L.faceY+3, "2   1", u.a("2", ""))

	// The snooze lever: drag the knob all the way down.
	c.put(L.leverX-2, L.levY-1, "SNOOZE", u.a("2", ""))
	c.put(L.leverX, L.levY, "┌─┐", "")
	for n := 0; n < 4; n++ {
		y := L.levY + 1 + n
		knob := " "
		attr := ""
		if n == u.Lever {
			knob, attr = "█", u.a("1;32", "1")
		}
		c.put(L.leverX, y, "│", "")
		c.put(L.leverX+1, y, knob, attr)
		c.put(L.leverX+2, y, "│", "")
		hits = append(hits, Hit{L.leverX, L.leverX + 2, y, "lever", n, ""})
	}
	c.put(L.leverX, L.levY+5, "└─┘", "")
	if u.Dragging {
		c.put(L.leverX+4, L.levY+4, "all the way down", u.a("2", ""))
	}

	// What it says.
	head := "It says:"
	if m.More() {
		head = fmt.Sprintf("It says (%d of %d):", m.At+1, len(m.Said))
	}
	c.put(L.ox, L.saysY, head, u.a("1", "1"))
	line := m.Line()
	for i := 0; i < len(line); i++ {
		x, y := L.ox+2+(i%8)*9, L.bytesY+i/8
		attr := ""
		bits := Byte(line[i])
		if u.Squinted && i == u.Cursor {
			c.put(x, y, bits, "7")
		} else {
			for j, b := range bits {
				if b == '1' {
					attr = u.a("1;33", "")
				} else {
					attr = u.a("2", "")
				}
				c.put(x+j, y, string(b), attr)
			}
		}
		hits = append(hits, Hit{x, x + 7, y, "byte", i, ""})
	}

	// The status line: a squint, or what just happened (in words: you, not the clock).
	if u.Squinted {
		c.put(L.ox, L.statusY, "Squinting at "+m.Squint(u.Cursor), u.a("36", ""))
	} else {
		c.put(L.ox, L.statusY, u.Note, u.a("36", ""))
	}

	// Buttons.
	x := L.ox
	for i, b := range u.buttons() {
		label := "[ " + b.label + " ]"
		attr := u.a("1", "1")
		if i == u.Focus {
			attr = "7"
		}
		c.put(x, L.buttonsY, label, attr)
		hits = append(hits, Hit{x, x + len([]rune(label)) - 1, L.buttonsY, "button", i, b.label})
		x += len([]rune(label)) + 2
	}

	// The back of the clock, or how to work it.
	if m.Back {
		c.put(L.ox, L.helpY, StickerText[0], u.a("35", ""))
		c.put(L.ox, L.helpY+1, StickerText[1], u.a("35", ""))
	} else {
		c.put(L.ox, L.helpY, "Mouse: click a byte to squint at it · drag the lever down to snooze · wheel", u.a("2", ""))
		c.put(L.ox, L.helpY+1, "Keys: arrows squint · s snooze · u up · t turn over · n next · Tab Enter · q", u.a("2", ""))
	}
	return c, hits
}

// HitAt is whatever is under the mouse at (x, y), if anything.
func (u *UI) HitAt(x, y int) *Hit {
	_, hits := u.Frame()
	for i := range hits {
		h := hits[i]
		if y == h.Y && x >= h.X0 && x <= h.X1 {
			return &h
		}
	}
	return nil
}

func (u *UI) snoozeByLever() {
	u.Lever, u.Dragging = 0, false
	u.do(Snooze)
}

func (u *UI) moveCursor(d int) {
	n := len(u.M.Line())
	if !u.Squinted {
		u.Squinted = true
		return
	}
	u.Cursor = ((u.Cursor+d)%n + n) % n
}

// Handle does what one key or mouse report asks.
func (u *UI) Handle(ev Event) {
	if ev.Mouse != nil {
		u.mouse(*ev.Mouse)
		return
	}
	switch ev.Key {
	case KCtrlC, KEsc:
		u.Quit = true
	case KLeft:
		u.moveCursor(-1)
	case KRight:
		u.moveCursor(1)
	case KUp:
		u.moveCursor(-8)
	case KDown:
		u.moveCursor(8)
	case KTab:
		u.Focus = (u.Focus + 1) % len(u.buttons())
	case KBackTab:
		n := len(u.buttons())
		u.Focus = (u.Focus + n - 1) % n
	case KEnter:
		u.buttons()[u.Focus].act(u)
	case KRune:
		switch ev.Rune {
		case ' ':
			u.buttons()[u.Focus].act(u)
		case 's', 'S', 'z', 'Z':
			if !u.M.Up {
				u.do(Snooze)
			}
		case 'u', 'U':
			if !u.M.Up {
				u.do(GetUp)
			}
		case 't', 'T':
			u.do(Turn)
		case 'n', 'N':
			u.do(Next)
		case 'q', 'Q':
			u.Quit = true
		}
	}
}

func (u *UI) mouse(m Mouse) {
	L := u.layout()
	if u.Dragging {
		switch m.Action {
		case Drag:
			n := m.Y - (L.levY + 1)
			u.Lever = max(0, min(3, n))
			return
		case Release:
			if u.Lever == 3 {
				u.snoozeByLever()
			} else {
				u.Lever, u.Dragging = 0, false // it springs back up
				u.Note = "The lever springs back. All the way down, or it does not count."
			}
			return
		}
	}
	h := u.HitAt(m.X, m.Y) // off the edge of the screen: nil, and nothing happens
	switch m.Action {
	case Press:
		if h == nil || m.Button != 0 {
			return
		}
		switch h.Kind {
		case "button":
			u.Focus = h.Index
			u.buttons()[h.Index].act(u)
		case "byte":
			if u.Squinted && u.Cursor == h.Index {
				u.Squinted = false
			} else {
				u.Cursor, u.Squinted = h.Index, true
			}
		case "lever":
			if u.M.Up {
				u.Note = "You are up. The lever is for people who are asleep."
				return
			}
			u.Dragging, u.Lever = true, h.Index
		}
	case WheelUp, WheelDown:
		d := 1
		if m.Action == WheelUp {
			d = -1
		}
		if h != nil && h.Kind == "lever" {
			if u.M.Up {
				return
			}
			u.Lever = max(0, min(3, u.Lever+d))
			if u.Lever == 3 {
				u.snoozeByLever()
			}
			return
		}
		if h != nil && h.Kind == "byte" {
			u.moveCursor(d)
		}
	}
}
