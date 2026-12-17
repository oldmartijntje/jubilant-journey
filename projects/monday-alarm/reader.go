package main

import (
	"bufio"
	"fmt"
	"io"
	"strconv"
	"strings"
)

// Reader mode: the morning in plain lines, for screen readers, pipes and
// tests. It decodes. A screen reader saying "zero one zero zero one zero zero
// one" four hundred times is not a puzzle, it is a punishment. With binary set
// it does not decode, and you get the bytes, as upstairs.

type Reader struct {
	W      io.Writer
	M      *Morning
	Binary bool
}

func (r *Reader) say() {
	m := r.M
	line := m.Line()
	bytes := MustEncode(line)
	if r.Binary {
		fmt.Fprintf(r.W, "       Clock: %s\n", strings.Join(bytes, " "))
		return
	}
	fmt.Fprintf(r.W, "       Clock (in binary, %d bytes, read out for you): %q\n", len(bytes), line)
	fmt.Fprintf(r.W, "       (it begins %s ...)\n", strings.Join(bytes[:4], " "))
}

func (r *Reader) face() {
	if r.Binary {
		fmt.Fprintf(r.W, "%s\n", FaceText(r.M.Minute))
		return
	}
	fmt.Fprintf(r.W, "%s  (the face shows %s)\n", Clock(r.M.Minute), FaceText(r.M.Minute))
}

func (r *Reader) Open() {
	fmt.Fprintln(r.W, "THE MONDAY ALARM. A bedside alarm clock, model DZ-7, 1987. It is Monday.")
	if !r.Binary {
		fmt.Fprintln(r.W, "The clock can only bring itself to say these things in binary. Upstairs, in the")
		fmt.Fprintln(r.W, "terminal, you would have to read the bytes; here they are read out for you.")
	}
	fmt.Fprintln(r.W)
	r.face()
	fmt.Fprintln(r.W, "       The clock rings. It makes no sound; it never has. It just lights up, guiltily.")
	r.say()
}

// Do takes one command in words. It returns false when the visitor leaves.
func (r *Reader) Do(cmd string) bool {
	f := strings.Fields(strings.ToLower(cmd))
	if len(f) == 0 {
		return true
	}
	var a Action
	switch f[0] {
	case "s", "snooze", "z":
		a = Snooze
	case "u", "up", "get", "getup":
		a = GetUp
	case "t", "turn", "over":
		a = Turn
	case "n", "next":
		a = Next
	case "q", "quit", "bye":
		fmt.Fprintln(r.W, "You leave the clock to it.")
		return false
	case "squint", "look":
		fmt.Fprintf(r.W, "> %s\n", strings.Join(f, " "))
		i, err := 0, error(nil)
		if len(f) > 1 {
			i, err = strconv.Atoi(f[1])
			i--
		}
		if s := r.M.Squint(i); err == nil && s != "" {
			fmt.Fprintln(r.W, "       Squinting at "+s)
		} else {
			fmt.Fprintf(r.W, "       There are %d bytes; squint 1 to %d.\n", len(r.M.Line()), len(r.M.Line()))
		}
		return true
	case "sticker", "back":
		if r.M.Back {
			for _, s := range StickerText {
				fmt.Fprintln(r.W, "       "+s)
			}
		} else {
			fmt.Fprintln(r.W, "       The sticker is on the back. Turn the clock over (it costs a snooze).")
		}
		return true
	case "say", "again":
		r.say()
		return true
	case "help", "?":
		fmt.Fprintln(r.W, "       snooze, up, turn, next, squint N, sticker, say, quit")
		return true
	default:
		fmt.Fprintf(r.W, "       The clock does not know %q. Try: snooze, up, turn, next, squint N, quit.\n", f[0])
		return true
	}
	fmt.Fprintf(r.W, "> %s\n", a)
	note := r.M.Act(a)
	if a == Snooze || a == GetUp {
		r.face()
	}
	fmt.Fprintln(r.W, "       "+note)
	if r.M.Done {
		return false
	}
	r.say()
	if r.M.Back && a == Turn && r.M.Paid && !r.M.Up {
		for _, s := range StickerText {
			fmt.Fprintln(r.W, "       "+s)
		}
	}
	return true
}

// Walk is the morning walked through: two snoozes, a look at the back, a
// snooze the clock cannot give, getting up, and what it says after.
var Walk = []string{"snooze", "squint 1", "turn", "snooze", "snooze", "up", "next", "next"}

func RunWalk(w io.Writer, binary bool) {
	r := &Reader{W: w, M: NewMorning(), Binary: binary}
	r.Open()
	for _, c := range Walk {
		fmt.Fprintln(w)
		if !r.Do(c) {
			break
		}
	}
	fmt.Fprintln(w)
	fmt.Fprintln(w, "It is Monday, and you are up.")
}

func RunReader(in io.Reader, w io.Writer, binary bool) {
	r := &Reader{W: w, M: NewMorning(), Binary: binary}
	r.Open()
	sc := bufio.NewScanner(in)
	for {
		fmt.Fprint(w, "\n(snooze, up, turn, next, squint N, quit) ")
		if !sc.Scan() {
			fmt.Fprintln(w, "\nYou fell asleep again. The clock forgives you. It always does.")
			return
		}
		if !r.Do(sc.Text()) {
			if r.M.Done {
				fmt.Fprintln(w, "It is Monday, and you are up.")
			}
			return
		}
	}
}
