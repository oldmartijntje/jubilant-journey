package main

import (
	"fmt"
	"regexp"
	"strings"
	"testing"
)

func press(x, y int) Event   { return Event{Mouse: &Mouse{Action: Press, X: x, Y: y}} }
func release(x, y int) Event { return Event{Mouse: &Mouse{Action: Release, X: x, Y: y}} }
func drag(x, y int) Event    { return Event{Mouse: &Mouse{Action: Drag, X: x, Y: y}} }
func wheel(down bool, x, y int) Event {
	a := WheelUp
	if down {
		a = WheelDown
	}
	return Event{Mouse: &Mouse{Action: a, X: x, Y: y, Button: -1}}
}

func find(t *testing.T, u *UI, kind, label string, index int) Hit {
	t.Helper()
	_, hits := u.Frame()
	for _, h := range hits {
		if h.Kind == kind && (label == "" || h.Label == label) && (label != "" || h.Index == index) {
			return h
		}
	}
	t.Fatalf("no %s %q %d on the face", kind, label, index)
	return Hit{}
}

func click(t *testing.T, u *UI, label string) {
	t.Helper()
	h := find(t, u, "button", label, 0)
	u.Handle(press(h.X0+1, h.Y))
	u.Handle(release(h.X0+1, h.Y))
}

func TestTheFaceIsBinaryOnly(t *testing.T) {
	for _, w := range []int{80, 120} {
		u := NewUI(false, w, 24)
		c, _ := u.Frame()
		plain := c.Plain()
		// None of the clock's words, and not the time in digits, are on the face.
		for _, word := range []string{"RING", "Sorry", "did not choose", "07:00", "7:00"} {
			if strings.Contains(plain, word) {
				t.Errorf("%q is on the face in words", word)
			}
		}
		if !strings.Contains(plain, strings.Join(MustEncode(Rings[0])[:8], " ")) {
			t.Errorf("the first eight bytes are not on the face:\n%s", plain)
		}
		for i, row := range strings.Split(plain, "\n") {
			if n := len([]rune(row)); n > w {
				t.Errorf("row %d is %d wide", i+1, n)
			}
		}
	}
}

func TestNothingIsCutOff(t *testing.T) {
	u := NewUI(false, 80, 24)
	check := func(what string) {
		u.Squinted = true
		u.Cursor = len(u.M.Line()) - 1
		u.Dragging = true
		c, _ := u.Frame()
		if c.clipped {
			t.Errorf("%s: something is cut off at 80x24:\n%s", what, c.Plain())
		}
		u.Dragging = false
	}
	check("ringing")
	u.M.Act(Turn)
	check("sticker")
	for _, a := range []Action{Snooze, Snooze, Snooze, GetUp, Next, Next} {
		u.M.Act(a)
		check(a.String())
	}
}

func TestNoColourMeansNoColour(t *testing.T) {
	u := NewUI(false, 80, 24)
	u.Squinted = true
	c, _ := u.Frame()
	sgr := regexp.MustCompile(`\x1b\[([0-9;]*)m`)
	for _, m := range sgr.FindAllStringSubmatch(c.ANSI(), -1) {
		for _, p := range strings.Split(m[1], ";") {
			if p != "" && p != "0" && p != "1" && p != "2" && p != "7" {
				t.Fatalf("NO_COLOR frame used SGR %q", m[1])
			}
		}
	}
	u.Color = true
	c, _ = u.Frame()
	if !strings.Contains(c.ANSI(), "\x1b[1;31m") {
		t.Error("with colour the lit LEDs should be red")
	}
	if strings.ContainsRune(c.ANSI(), '\a') {
		t.Error("a bell!")
	}
}

func TestClickingAByteSquintsAtIt(t *testing.T) {
	u := NewUI(false, 80, 24)
	h := find(t, u, "byte", "", 5) // the sixth byte of "RING. RING..." is a space
	u.Handle(press(h.X0+3, h.Y))
	if !u.Squinted || u.Cursor != 5 {
		t.Fatalf("not squinting at 5: %+v", u)
	}
	c, _ := u.Frame()
	if !strings.Contains(c.Plain(), "byte 6 of 55: 00100000  is  32") {
		t.Fatalf("squint line missing:\n%s", c.Plain())
	}
	u.Handle(press(h.X0, h.Y))
	if u.Squinted {
		t.Error("clicking it again should let it go")
	}
	u.Handle(wheel(true, h.X0, h.Y))
	u.Handle(wheel(true, h.X0, h.Y))
	if !u.Squinted || u.Cursor != 6 {
		t.Errorf("wheel: %+v", u)
	}
	u.Handle(Event{Key: KLeft})
	u.Handle(Event{Key: KUp})
	if u.Cursor != 55-3 {
		t.Errorf("arrows wrap: cursor %d", u.Cursor)
	}
}

func TestTheLever(t *testing.T) {
	u := NewUI(false, 80, 24)
	knob := find(t, u, "lever", "", 0)
	// Half way, and let go: it springs back and nothing happens.
	u.Handle(press(knob.X0+1, knob.Y))
	u.Handle(drag(knob.X0+1, knob.Y+1))
	u.Handle(drag(knob.X0+1, knob.Y+2))
	if u.Lever != 2 {
		t.Fatalf("lever at %d", u.Lever)
	}
	u.Handle(release(knob.X0+1, knob.Y+2))
	if u.Lever != 0 || u.M.Pressed != 0 {
		t.Fatalf("half a pull counted: %+v %+v", u, u.M)
	}
	// All the way (and past the bottom, off the lever): one snooze.
	u.Handle(press(knob.X0+1, knob.Y))
	u.Handle(drag(knob.X0+5, knob.Y+9))
	u.Handle(release(knob.X0+5, knob.Y+9))
	if u.M.Pressed != 1 || u.Lever != 0 || u.M.Line() != Rings[1] {
		t.Fatalf("a full pull did not snooze: %+v", u.M)
	}
	// Three wheel notches down over the lever: another.
	for i := 0; i < 3; i++ {
		u.Handle(wheel(true, knob.X0, knob.Y+1))
	}
	if u.M.Pressed != 2 {
		t.Fatalf("wheel did not snooze: %+v", u.M)
	}
}

func TestOffTheEdgeDoesNothing(t *testing.T) {
	u := NewUI(false, 80, 24)
	before := fmt.Sprintf("%+v %+v", *u, *u.M)
	for _, ev := range []Event{press(300, 21), press(81, 3), press(1, 99), press(0, 0), wheel(true, 500, 500), release(300, 300)} {
		u.Handle(ev)
	}
	if after := fmt.Sprintf("%+v %+v", *u, *u.M); after != before {
		t.Fatalf("a click off the edge changed things:\n%s\n%s", before, after)
	}
	// And right-clicking a button is not pressing it.
	h := find(t, u, "button", "Snooze", 0)
	u.Handle(Event{Mouse: &Mouse{Action: Press, Button: 2, X: h.X0, Y: h.Y}})
	if u.M.Pressed != 0 {
		t.Fatal("right click snoozed")
	}
}

func TestAWholeMorningByMouse(t *testing.T) {
	u := NewUI(true, 100, 30)
	click(t, u, "Snooze")
	click(t, u, "Turn over")
	c, _ := u.Frame()
	if !strings.Contains(c.Plain(), "A-Z = 65-90") || u.M.Left != 1 {
		t.Fatalf("no sticker:\n%s", c.Plain())
	}
	click(t, u, "Snooze")
	click(t, u, "Snooze")
	if u.M.Line() != Refused {
		t.Fatalf("%q", u.M.Line())
	}
	click(t, u, "Get up")
	if !u.M.Up || u.M.Line() != UpLate {
		t.Fatal("not up")
	}
	click(t, u, "Next")
	if u.M.Line() != "I am four minutes fast, on purpose. It is only 07:14." {
		t.Fatalf("%q", u.M.Line())
	}
	click(t, u, "Next")
	click(t, u, "Next")
	if !u.M.Done {
		t.Fatal("not done")
	}
	click(t, u, "Quit")
	if !u.Quit {
		t.Fatal("cannot leave")
	}
}

func TestAWholeMorningByKeyboard(t *testing.T) {
	u := NewUI(false, 80, 24)
	keys := []Event{{Key: KTab}, {Key: KEnter}} // Tab to Get up, Enter
	for _, k := range keys {
		u.Handle(k)
	}
	if u.M.Line() != UpEarly {
		t.Fatalf("%q", u.M.Line())
	}
	for _, r := range "nnn" {
		u.Handle(Event{Key: KRune, Rune: r})
	}
	if !u.M.Done {
		t.Fatal("not done")
	}
	u.Handle(Event{Key: KRune, Rune: 'q'})
	if !u.Quit {
		t.Fatal("q")
	}
}

func TestTooSmall(t *testing.T) {
	u := NewUI(false, 60, 20)
	c, hits := u.Frame()
	if len(hits) != 0 || !strings.Contains(c.Plain(), "needs 80x24 or more") {
		t.Fatalf("%s", c.Plain())
	}
	u.Handle(press(5, 5))
	u.Handle(Event{Key: KRune, Rune: 'q'})
	if !u.Quit {
		t.Fatal("q should still work")
	}
}
