package main

import "unicode/utf8"

// Keys and xterm mouse reports (SGR mode 1006, and the old X10 form if a
// terminal sends it anyway), read out of a raw terminal's bytes.

type Key int

const (
	KNone Key = iota
	KRune
	KUp
	KDown
	KLeft
	KRight
	KEnter
	KTab
	KBackTab
	KEsc
	KBackspace
	KCtrlC
)

type MouseAction int

const (
	Press MouseAction = iota
	Release
	Drag
	Move
	WheelUp
	WheelDown
)

type Mouse struct {
	Action           MouseAction
	Button           int // 0 left, 1 middle, 2 right, -1 none or not known
	X, Y             int // 1-based, as the terminal counts
	Shift, Alt, Ctrl bool
}

type Event struct {
	Key   Key
	Rune  rune
	Mouse *Mouse
}

// The biggest coordinate we believe. SGR can report anything; a column of a
// hundred thousand is a terminal having a bad day, and it is dropped.
const MaxCoord = 9999

// Parse reads as many whole events as buf holds and returns what is left over
// (the start of a sequence that has not finished arriving). final means no
// more bytes are coming just now: a lone ESC is then the Escape key, and a
// half-finished sequence is dropped.
func Parse(buf []byte, final bool) ([]Event, []byte) {
	var evs []Event
	i := 0
	for i < len(buf) {
		c := buf[i]
		if c == 0x1b {
			ev, n, ok := parseEsc(buf[i:], final)
			if !ok {
				if final {
					if len(buf)-i == 1 {
						evs = append(evs, Event{Key: KEsc})
					}
					return evs, nil
				}
				return evs, buf[i:]
			}
			if ev != nil {
				evs = append(evs, *ev)
			}
			i += n
			continue
		}
		switch {
		case c == '\r' || c == '\n':
			evs = append(evs, Event{Key: KEnter})
		case c == '\t':
			evs = append(evs, Event{Key: KTab})
		case c == 0x7f || c == 0x08:
			evs = append(evs, Event{Key: KBackspace})
		case c == 0x03:
			evs = append(evs, Event{Key: KCtrlC})
		case c < 0x20:
			// some other control byte: ignored
		default:
			if !utf8.FullRune(buf[i:]) && !final {
				return evs, buf[i:]
			}
			r, n := utf8.DecodeRune(buf[i:])
			if r != utf8.RuneError {
				evs = append(evs, Event{Key: KRune, Rune: r})
			}
			i += n
			continue
		}
		i++
	}
	return evs, nil
}

// parseEsc reads one sequence that starts with ESC. ok=false means it has not
// all arrived. ev=nil with ok=true means it was read and thrown away.
func parseEsc(b []byte, final bool) (ev *Event, n int, ok bool) {
	if len(b) < 2 {
		return nil, 0, false
	}
	switch b[1] {
	case 'O': // SS3 arrows, from terminals in application cursor mode
		if len(b) < 3 {
			return nil, 0, false
		}
		if k := arrow(b[2]); k != KNone {
			return &Event{Key: k}, 3, true
		}
		return nil, 3, true
	case '[':
	default:
		// Alt+key: ESC then the key. Read as Escape, and leave the key be.
		return &Event{Key: KEsc}, 1, true
	}
	if len(b) >= 3 && b[2] == 'M' { // X10 mouse: ESC [ M Cb Cx Cy
		if len(b) < 6 {
			return nil, 0, false
		}
		cb, cx, cy := int(b[3])-32, int(b[4])-32, int(b[5])-32
		if cb < 0 || cx < 1 || cy < 1 { // a coordinate past 223 arrives as 0: out of range
			return nil, 6, true
		}
		m := mouseFrom(cb, cx, cy, false)
		return &Event{Mouse: m}, 6, true
	}
	if len(b) >= 3 && b[2] == '<' { // SGR mouse: ESC [ < b ; x ; y M|m
		var nums [3]int
		k, digits, bad := 0, 0, false
		for j := 3; j < len(b); j++ {
			c := b[j]
			switch {
			case c >= '0' && c <= '9':
				digits++
				if digits > 6 { // nonsense: keep reading to the end, but it will be dropped
					nums[k] = MaxCoord + 1
				} else {
					nums[k] = nums[k]*10 + int(c-'0')
				}
			case c == ';':
				if digits == 0 || k == 2 {
					bad = true // keep reading to the end of it, then drop it
				} else {
					k++
					digits = 0
				}
			case c == 'M' || c == 'm':
				if bad || k != 2 || digits == 0 {
					return nil, j + 1, true
				}
				x, y := nums[1], nums[2]
				if x < 1 || y < 1 || x > MaxCoord || y > MaxCoord || nums[0] > 255 {
					return nil, j + 1, true
				}
				return &Event{Mouse: mouseFrom(nums[0], x, y, c == 'm')}, j + 1, true
			default:
				return nil, j + 1, true // not a mouse report after all
			}
			if j-3 > 32 {
				return nil, j + 1, true
			}
		}
		return nil, 0, false
	}
	// Some other CSI: parameters then a final byte in @..~.
	for j := 2; j < len(b); j++ {
		c := b[j]
		if c >= 0x40 && c <= 0x7e {
			switch {
			case arrow(c) != KNone:
				return &Event{Key: arrow(c)}, j + 1, true
			case c == 'Z':
				return &Event{Key: KBackTab}, j + 1, true
			}
			return nil, j + 1, true
		}
		if j > 32 {
			return nil, j + 1, true
		}
	}
	return nil, 0, false
}

func arrow(c byte) Key {
	switch c {
	case 'A':
		return KUp
	case 'B':
		return KDown
	case 'C':
		return KRight
	case 'D':
		return KLeft
	}
	return KNone
}

func mouseFrom(cb, x, y int, release bool) *Mouse {
	m := &Mouse{X: x, Y: y, Shift: cb&4 != 0, Alt: cb&8 != 0, Ctrl: cb&16 != 0, Button: cb & 3}
	switch {
	case cb&64 != 0:
		switch cb & 3 {
		case 0:
			m.Action = WheelUp
		case 1:
			m.Action = WheelDown
		default:
			m.Action = Move // sideways wheels: nothing to do with clocks
		}
		m.Button = -1
	case release:
		m.Action = Release
	case cb&32 != 0:
		if cb&3 == 3 {
			m.Action, m.Button = Move, -1
		} else {
			m.Action = Drag
		}
	case cb&3 == 3: // X10 release does not say which button
		m.Action, m.Button = Release, -1
	default:
		m.Action = Press
	}
	return m
}
