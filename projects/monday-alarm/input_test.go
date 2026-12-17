package main

import (
	"fmt"
	"testing"
)

func one(t *testing.T, s string) Event {
	t.Helper()
	evs, rest := Parse([]byte(s), true)
	if len(evs) != 1 || len(rest) != 0 {
		t.Fatalf("%q: %d events, rest %q", s, len(evs), rest)
	}
	return evs[0]
}

func TestSGRPressReleaseDrag(t *testing.T) {
	cases := []struct {
		in   string
		want Mouse
	}{
		{"\x1b[<0;10;5M", Mouse{Action: Press, Button: 0, X: 10, Y: 5}},
		{"\x1b[<0;10;5m", Mouse{Action: Release, Button: 0, X: 10, Y: 5}},
		{"\x1b[<2;1;1M", Mouse{Action: Press, Button: 2, X: 1, Y: 1}},
		{"\x1b[<32;11;7M", Mouse{Action: Drag, Button: 0, X: 11, Y: 7}},
		{"\x1b[<35;40;12M", Mouse{Action: Move, Button: -1, X: 40, Y: 12}},
		{"\x1b[<64;3;4M", Mouse{Action: WheelUp, Button: -1, X: 3, Y: 4}},
		{"\x1b[<65;3;4M", Mouse{Action: WheelDown, Button: -1, X: 3, Y: 4}},
		{"\x1b[<20;7;8M", Mouse{Action: Press, Button: 0, X: 7, Y: 8, Shift: true, Ctrl: true}},
		{"\x1b[<8;300;2M", Mouse{Action: Press, Button: 0, X: 300, Y: 2, Alt: true}}, // past 223: SGR copes
	}
	for _, c := range cases {
		ev := one(t, c.in)
		if ev.Mouse == nil || *ev.Mouse != c.want {
			t.Errorf("%q: got %+v, want %+v", c.in, ev.Mouse, c.want)
		}
	}
}

func TestOutOfRangeAndBrokenReportsAreDropped(t *testing.T) {
	for _, s := range []string{
		"\x1b[<0;0;5M",           // column 0 does not exist
		"\x1b[<0;5;0M",           // nor does row 0
		"\x1b[<0;99999999999;5M", // a column of a hundred billion
		"\x1b[<0;10000;5M",       // past MaxCoord
		"\x1b[<0;5M",             // too few numbers
		"\x1b[<0;5;6;7M",         // too many
		"\x1b[<0;;6M",            // an empty one
		"\x1b[<0;5;6x",           // not a mouse report after all
		"\x1b[M\x20\x20\x30",     // X10 with column 0: out of range
	} {
		evs, rest := Parse([]byte(s+"q"), true)
		if len(evs) != 1 || evs[0].Key != KRune || evs[0].Rune != 'q' || len(rest) != 0 {
			t.Errorf("%q: %+v rest %q (wanted only the q after it)", s, evs, rest)
		}
	}
	// X10 inside range still works.
	ev := one(t, "\x1b[M\x20\x2a\x25")
	if ev.Mouse == nil || *ev.Mouse != (Mouse{Action: Press, Button: 0, X: 10, Y: 5}) {
		t.Errorf("x10: %+v", ev.Mouse)
	}
	ev = one(t, "\x1b[M\x23\x2a\x25")
	if ev.Mouse.Action != Release {
		t.Errorf("x10 release: %+v", ev.Mouse)
	}
}

func TestSequencesSplitAcrossReads(t *testing.T) {
	full := "\x1b[<0;12;6M\x1b[<0;12;6ms\x1b[A"
	for cut := 1; cut < len(full); cut++ {
		evs, rest := Parse([]byte(full[:cut]), false)
		more, rest2 := Parse(append(rest, full[cut:]...), true)
		evs = append(evs, more...)
		if len(evs) != 4 || len(rest2) != 0 {
			t.Fatalf("cut at %d: %d events", cut, len(evs))
		}
		if evs[0].Mouse.Action != Press || evs[1].Mouse.Action != Release || evs[2].Rune != 's' || evs[3].Key != KUp {
			t.Fatalf("cut at %d: %+v", cut, evs)
		}
	}
}

func TestKeys(t *testing.T) {
	cases := map[string]Key{
		"\x1b[A": KUp, "\x1b[B": KDown, "\x1b[C": KRight, "\x1b[D": KLeft,
		"\x1bOA": KUp, "\x1b[1;5D": KLeft, "\x1b[Z": KBackTab,
		"\r": KEnter, "\n": KEnter, "\t": KTab, "\x7f": KBackspace, "\x03": KCtrlC, "\x1b": KEsc,
	}
	for in, want := range cases {
		if ev := one(t, in); ev.Key != want {
			t.Errorf("%q: %v, want %v", in, ev.Key, want)
		}
	}
	if ev := one(t, "é"); ev.Rune != 'é' {
		t.Error("é")
	}
	// A lone ESC waits if more might come, and an unknown CSI is swallowed whole.
	if evs, rest := Parse([]byte("\x1b"), false); len(evs) != 0 || string(rest) != "\x1b" {
		t.Error("lone ESC did not wait")
	}
	if evs, _ := Parse([]byte("\x1b[200~x"), true); len(evs) != 1 || evs[0].Rune != 'x' {
		t.Errorf("unknown CSI: %+v", evs)
	}
}

func TestParserNeverPanics(t *testing.T) {
	seeds := []string{"\x1b[<", "\x1b[M", "\x1b[<0;1", "\x1bO", "\x1b[", "\xff\xfe", "\x1b[<65;1;1"}
	for _, s := range seeds {
		for i := 0; i < 256; i++ {
			for _, final := range []bool{true, false} {
				func() {
					defer func() {
						if p := recover(); p != nil {
							t.Fatalf("%q+%d: %v", s, i, p)
						}
					}()
					Parse([]byte(s+string(rune(i))+fmt.Sprint(i)), final)
				}()
			}
		}
	}
}
