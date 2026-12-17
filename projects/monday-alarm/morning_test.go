package main

import (
	"strings"
	"testing"
)

func TestEveryLineFitsOnTheFace(t *testing.T) {
	for _, line := range AllLines() {
		if len(line) > MaxLine {
			t.Errorf("%q is %d bytes; the face holds %d", line, len(line), MaxLine)
		}
		for _, c := range []byte(line) {
			if c < 32 || c > 126 {
				t.Errorf("%q has byte %d", line, c)
			}
		}
	}
	if len(Rings) != Snoozes {
		t.Errorf("%d rings for %d snoozes", len(Rings), Snoozes)
	}
}

func TestTheStickerCostsASnooze(t *testing.T) {
	m := NewMorning()
	m.Act(Turn)
	if m.Left != Snoozes-1 || !m.Back || m.Line() != Sticker {
		t.Fatalf("after turning over: %+v", m)
	}
	m.Act(Turn)
	m.Act(Turn)
	if m.Left != Snoozes-1 || m.Line() != BackAgain {
		t.Fatalf("paid once, and only once: %+v", m)
	}
	m = NewMorning()
	for i := 0; i < Snoozes; i++ {
		m.Act(Snooze)
	}
	m.Act(Turn)
	if m.Left != 0 || m.Line() != StickerFree {
		t.Fatalf("with nothing to pay, the sticker is free: %+v", m)
	}
}

func TestUpAtSevenIsTooMuchForIt(t *testing.T) {
	m := NewMorning()
	m.Act(GetUp)
	if m.Line() != UpEarly {
		t.Fatalf("%q", m.Line())
	}
	m.Act(Next)
	if !strings.Contains(m.Line(), "only 06:56") {
		t.Fatalf("%q", m.Line())
	}
	m.Act(Next)
	if m.Line() != Farewell {
		t.Fatalf("%q", m.Line())
	}
	m.Act(Next)
	if !m.Done {
		t.Fatal("not done")
	}
}

// Every way through a morning, up to ten things done: nothing breaks, nothing
// goes negative, the clock always has something to say that fits on its face,
// and nine minutes only ever pass on a snooze.
func TestEveryMorning(t *testing.T) {
	var walk func(m *Morning, depth int)
	count := 0
	walk = func(m *Morning, depth int) {
		count++
		if m.Left < 0 || m.Left > Snoozes || m.Pressed > Snoozes {
			t.Fatalf("bad snoozes: %+v", m)
		}
		if m.Minute != Start+m.Pressed*SnoozeMins {
			t.Fatalf("time slipped: %+v", m)
		}
		if l := m.Line(); l == "" || len(l) > MaxLine {
			t.Fatalf("bad line: %q", l)
		}
		if depth == 10 || m.Done {
			return
		}
		for a := Snooze; a <= Next; a++ {
			c := *m
			c.Said = append([]string{}, m.Said...)
			if note := c.Act(a); note == "" {
				t.Fatalf("%v said nothing", a)
			}
			walk(&c, depth+1)
		}
	}
	walk(NewMorning(), 0)
	if count < 100000 {
		t.Fatalf("only %d mornings", count)
	}
}
