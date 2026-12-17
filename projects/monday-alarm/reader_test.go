package main

import (
	"bytes"
	"strings"
	"testing"
)

func TestTheWalk(t *testing.T) {
	var b bytes.Buffer
	RunWalk(&b, false)
	out := b.String()
	for _, want := range []string{
		Rings[0], Rings[1], Sticker, LastRing, Refused, UpLate,
		"It is only 07:14.", Farewell, "A-Z = 65-90",
		"07:00  (the face shows 0000 0111 : 0000 0000)",
		"Squinting at byte 1 of 56: 01010010  is  64 + 16 + 2 = 82",
		"It is Monday, and you are up.",
	} {
		if !strings.Contains(out, want) {
			t.Errorf("the walk never says %q", want)
		}
	}
	if strings.ContainsAny(out, "\a\x1b") {
		t.Error("escape or bell in reader output")
	}
}

func TestBinaryKeepsTheSecret(t *testing.T) {
	var b bytes.Buffer
	RunWalk(&b, true)
	out := b.String()
	for _, l := range AllLines() {
		if strings.Contains(out, l) {
			t.Errorf("binary walk gave away %q", l)
		}
	}
	if !strings.Contains(out, strings.Join(MustEncode(Farewell), " ")) {
		t.Error("the farewell is not there in binary")
	}
	if !strings.Contains(out, "0000 0111 : 0001 1000") {
		t.Error("no face")
	}
}

func TestAScriptedSession(t *testing.T) {
	in := strings.NewReader("help\nsquint 99\nsquint 3\nsticker\nflap\nturn\nsticker\nsnooze\nup\nnext\nnext\nnext\n")
	var b bytes.Buffer
	RunReader(in, &b, false)
	out := b.String()
	for _, want := range []string{
		"There are 55 bytes; squint 1 to 55.",
		"Squinting at byte 3 of 55: 01001110  is  64 + 8 + 4 + 2 = 78",
		"Turn the clock over (it costs a snooze)",
		`The clock does not know "flap"`,
		"space = 32",
		Rings[1], UpLate, "It is only 07:05.", Farewell,
		"The clock goes quiet. It is Monday, and you are up.",
	} {
		if !strings.Contains(out, want) {
			t.Errorf("missing %q in:\n%s", want, out)
		}
	}
	b.Reset()
	RunReader(strings.NewReader("snooze\n"), &b, false)
	if !strings.Contains(b.String(), "You fell asleep again.") {
		t.Error("EOF should be falling asleep")
	}
}
