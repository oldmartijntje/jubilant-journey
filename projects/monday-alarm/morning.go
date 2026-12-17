package main

import "fmt"

// A Monday morning with a bedside alarm clock (model DZ-7, made in 1987) that
// has rung on two thousand and thirty-one Mondays and felt terrible about every
// one of them. It cannot say so in words. It says so in binary.

const (
	Start      = 7 * 60 // the clock rings at seven
	SnoozeMins = 9
	Snoozes    = 3
	FastBy     = 4 // a secret, until the end
)

// What the clock rings with, by how many snoozes you have pressed.
var Rings = []string{
	"RING. RING. Sorry. It is Monday. I did not choose this.",
	"RING. Sorry again. The kettle has been asking after you.",
	"RING. I have rung on 2,031 Mondays. I remember them all.",
}

// When the last snooze has gone.
const LastRing = "RING. That was the last snooze. I am so sorry. I mean it."

const (
	Refused     = "I would if I could. I am holding the lever. Please get up."
	Sticker     = "That is my back. Be gentle. There is a sticker on it."
	StickerFree = "No snoozes left, so the sticker is free. I owe you one."
	BackAgain   = "Hello again. The sticker is still there. So am I."
	FrontAgain  = "Thank you. My front is my good side."
	UpEarly     = "You are up at seven. On a Monday. I think I might cry."
	UpLate      = "You are up. I am so proud of you. And so sorry."
	Confession  = "I am four minutes fast, on purpose. It is only %s."
	Farewell    = "See you tomorrow. Tomorrow is Tuesday. Tuesday is fine."
	UpAlready   = "You are up. The lever is for people who are asleep."
)

// The longest line the face has room for: eight rows of eight bytes.
const MaxLine = 64

// AllLines is everything the clock can ever say (the tests read every one).
func AllLines() []string {
	all := append([]string{}, Rings...)
	all = append(all, LastRing, Refused, Sticker, StickerFree, BackAgain, FrontAgain,
		UpEarly, UpLate, fmt.Sprintf(Confession, Clock(Start+Snoozes*SnoozeMins-FastBy)), Farewell, UpAlready)
	return all
}

type Action int

const (
	Snooze Action = iota
	GetUp
	Turn
	Next
)

func (a Action) String() string {
	return [...]string{"snooze", "get up", "turn over", "next"}[a]
}

type Morning struct {
	Minute  int      // minutes since midnight, on the clock's (fast) face
	Left    int      // snoozes left
	Pressed int      // snoozes pressed
	Paid    bool     // the sticker on the back has been paid for
	Back    bool     // the clock is turned round, sticker showing
	Up      bool     // you got up
	Done    bool     // the clock has said all it has to say
	Said    []string // what it is saying (more than one line only at the end)
	At      int      // which of Said is on the face
}

func NewMorning() *Morning {
	return &Morning{Minute: Start, Left: Snoozes, Said: []string{Rings[0]}}
}

// Line is what the clock is saying now.
func (m *Morning) Line() string { return m.Said[m.At] }

// More is true when the clock has another line after this one.
func (m *Morning) More() bool { return m.At < len(m.Said)-1 }

func (m *Morning) say(lines ...string) { m.Said, m.At = lines, 0 }

// Act does one thing and says, in words, what happened (for reader mode).
func (m *Morning) Act(a Action) string {
	if m.Done {
		return "The clock has said all it has to say."
	}
	switch a {
	case Snooze:
		if m.Up {
			m.say(UpAlready)
			return "You reach for the snooze lever, standing up."
		}
		if m.Left == 0 {
			m.say(Refused)
			return "You pull the snooze lever. It will not go down."
		}
		m.Left--
		m.Pressed++
		m.Minute += SnoozeMins
		if m.Left == 0 {
			m.say(LastRing)
		} else {
			m.say(Rings[m.Pressed])
		}
		return "You pull the snooze lever. Nine minutes pass. It rings again, without a sound."
	case Turn:
		if m.Up {
			m.Back = !m.Back
			return "You turn the clock round, on your way out."
		}
		if m.Paid {
			m.Back = !m.Back
			if m.Back {
				m.say(BackAgain)
				return "You turn the clock round again. The sticker is free now."
			}
			m.say(FrontAgain)
			return "You turn the clock back to face you."
		}
		m.Paid, m.Back = true, true
		if m.Left == 0 {
			m.say(StickerFree)
			return "You turn the clock round. There is a sticker on its back. (No snoozes left to pay with, so it is free.)"
		}
		m.Left--
		m.say(Sticker)
		return "You turn the clock round, which wakes you up a bit: that costs a snooze. There is a sticker on its back."
	case GetUp:
		if m.Up {
			return "You are already up."
		}
		m.Up = true
		first := UpLate
		if m.Pressed == 0 && m.Minute == Start {
			first = UpEarly
		}
		m.say(first, fmt.Sprintf(Confession, Clock(m.Minute-FastBy)), Farewell)
		return "You get up. Both feet. On the floor. On a Monday."
	case Next:
		if m.More() {
			m.At++
			return "The clock goes on."
		}
		if m.Up {
			m.Done = true
			return "The clock goes quiet. It is Monday, and you are up."
		}
		return "The clock has nothing more to say. It is still ringing, silently."
	}
	return ""
}

// Squints at byte i of the current line, as the face does it: place values.
func (m *Morning) Squint(i int) string {
	line := m.Line()
	if i < 0 || i >= len(line) {
		return ""
	}
	return fmt.Sprintf("byte %d of %d: %s  is  %s", i+1, len(line), Byte(line[i]), Squint(line[i]))
}

// The sticker on the back: not the letters themselves, just where to count from.
var StickerText = []string{
	"STICKER (back of clock): A-Z = 65-90   a-z = 97-122   0-9 = 48-57",
	"space = 32   ! = 33   ' = 39   , = 44   . = 46   ? = 63      (count from there)",
}
