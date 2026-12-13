package main

// The Gravel Cup: lawn bowls for pebbles. Every delivery is read off the commit SHAs,
// two bytes a bowl, so the same commits always give the same tournament.

import (
	"encoding/hex"
	"fmt"
	"math"
	"sort"
)

const (
	RinkLength   = 300.0 // cm, mat to ditch: a pebble rink is a small rink
	PebbleRadius = 3.0
	JackRadius   = 1.0 // the jack is a marble, named Jack
	KissDistance = PebbleRadius + JackRadius
	BowlsEach    = 2 // pairs: two bowls a pebble an end
	ShotsToWin   = 7
	MaxEnds      = 9
)

// Pebble names, given out in this order to the sponsors.
var pebbleNames = []string{
	"Flint", "Little Shale", "Quartz Mabel", "Old Granite",
	"Skimmer", "Pumice (floats)", "Gritty Pete", "Smooth Agnes",
}

type Pebble struct {
	Name    string
	Sponsor Commit
	Lumpy   float64 // 0.6 (nearly round) to 1.4 (a potato)
}

// Bowl is one delivery, where it came to rest.
type Bowl struct {
	Owner  int // 0 or 1 within the match
	X, Y   float64
	Ditch  bool
	Kissed bool
}

type End struct {
	Number   int
	JackY    float64
	Bowls    []Bowl
	Winner   int // -1 for a dead end
	Shots    int
	Measured bool
	Clacks   int
}

type Match struct {
	Round  string
	A, B   *Pebble
	Ends   []End
	Score  [2]int
	Winner *Pebble
	Loser  *Pebble
}

// Kiss is a toucher, for the honours board.
type Kiss struct {
	Pebble *Pebble
	Round  string
	End    int
}

// Stream hands out bytes from the SHAs in order, round and round.
type Stream struct {
	b []byte
	i int
}

func NewStream(cs []Commit) *Stream {
	s := &Stream{}
	for _, c := range cs {
		if raw, err := hex.DecodeString(c.SHA); err == nil {
			s.b = append(s.b, raw...)
		}
	}
	if len(s.b) == 0 {
		s.b = []byte{128}
	}
	return s
}

func (s *Stream) Next() byte { v := s.b[s.i%len(s.b)]; s.i++; return v }

// unit turns a byte into -1..1.
func unit(b byte) float64 { return (float64(b) - 127.5) / 127.5 }

func Entrants(cs []Commit) []*Pebble {
	ps := make([]*Pebble, 8)
	for i := 0; i < 8; i++ {
		raw, _ := hex.DecodeString(cs[i].SHA)
		ps[i] = &Pebble{Name: pebbleNames[i], Sponsor: cs[i], Lumpy: 0.6 + 0.8*float64(raw[0])/255}
	}
	return ps
}

// Draw seeds the pebbles by their sponsors' SHAs, lowest first, and pairs 1v8, 4v5, 2v7, 3v6.
func Draw(ps []*Pebble) []*Pebble {
	seeded := append([]*Pebble(nil), ps...)
	sort.Slice(seeded, func(i, j int) bool { return seeded[i].Sponsor.SHA < seeded[j].Sponsor.SHA })
	order := []int{0, 7, 3, 4, 1, 6, 2, 5}
	out := make([]*Pebble, 8)
	for i, k := range order {
		out[i] = seeded[k]
	}
	return out
}

func dist(x1, y1, x2, y2 float64) float64 { return math.Hypot(x1-x2, y1-y2) }

// deliver rolls one bowl, nudging any bowl it lands on (a clack).
func deliver(s *Stream, p *Pebble, owner int, jackY float64, bowls []Bowl) (Bowl, int) {
	weight := unit(s.Next()) * 34 * p.Lumpy
	line := unit(s.Next()) * 18 * p.Lumpy
	b := Bowl{Owner: owner, X: line, Y: jackY + weight}
	clacks := 0
	for i := range bowls {
		o := &bowls[i]
		if o.Ditch {
			continue
		}
		if d := dist(b.X, b.Y, o.X, o.Y); d < 2*PebbleRadius {
			push := 2*PebbleRadius - d + 4 // the one that was there goes on a little
			o.Y += push
			if o.Y > RinkLength {
				o.Ditch = true
			}
			o.Kissed = o.Kissed && !o.Ditch && dist(o.X, o.Y, 0, jackY) < KissDistance
			clacks++
		}
	}
	if b.Y > RinkLength {
		b.Ditch = true
	}
	b.Kissed = !b.Ditch && dist(b.X, b.Y, 0, jackY) < KissDistance
	return b, clacks
}

// playEnd: the pebble who won the last end sends the jack and goes first.
func playEnd(s *Stream, n int, ps [2]*Pebble, first int) End {
	e := End{Number: n, JackY: 180 + 80*float64(s.Next())/255, Winner: -1}
	for k := 0; k < 2*BowlsEach; k++ {
		who := (first + k) % 2
		b, c := deliver(s, ps[who], who, e.JackY, e.Bowls)
		e.Bowls = append(e.Bowls, b)
		e.Clacks += c
	}
	near := [2]float64{math.Inf(1), math.Inf(1)}
	for _, b := range e.Bowls {
		if !b.Ditch {
			near[b.Owner] = math.Min(near[b.Owner], dist(b.X, b.Y, 0, e.JackY))
		}
	}
	if math.IsInf(near[0], 1) && math.IsInf(near[1], 1) {
		return e // every bowl in the ditch: a dead end
	}
	w := 0
	if near[1] < near[0] {
		w = 1
	}
	e.Winner = w
	e.Measured = math.Abs(near[0]-near[1]) < 0.5
	for _, b := range e.Bowls {
		if !b.Ditch && b.Owner == w && dist(b.X, b.Y, 0, e.JackY) < near[1-w] {
			e.Shots++
		}
	}
	return e
}

func PlayMatch(s *Stream, round string, a, b *Pebble) *Match {
	m := &Match{Round: round, A: a, B: b}
	ps := [2]*Pebble{a, b}
	first := int(s.Next() % 2) // the toss
	for n := 1; ; n++ {
		e := playEnd(s, n, ps, first)
		m.Ends = append(m.Ends, e)
		if e.Winner >= 0 {
			m.Score[e.Winner] += e.Shots
			first = e.Winner
		}
		decided := m.Score[0] != m.Score[1] && (m.Score[0] >= ShotsToWin || m.Score[1] >= ShotsToWin || n >= MaxEnds)
		if decided || n >= 30 {
			break
		}
	}
	w := 0
	if m.Score[1] > m.Score[0] || (m.Score[1] == m.Score[0] && s.Next()%2 == 1) {
		w = 1
	}
	m.Winner, m.Loser = ps[w], ps[1-w]
	return m
}

// Tournament is the whole Gravel Cup.
type Tournament struct {
	Entrants []*Pebble
	Draw     []*Pebble
	Rounds   [][]*Match // quarter-finals, semi-finals, the final
	Kisses   []Kiss
	Champion *Pebble
	Bowls    int
}

var roundNames = []string{"Quarter-final", "Semi-final", "The final"}

func Play(cs []Commit) *Tournament {
	t := &Tournament{Entrants: Entrants(cs)}
	t.Draw = Draw(t.Entrants)
	s := NewStream(cs)
	field := t.Draw
	for r := 0; len(field) > 1; r++ {
		var round []*Match
		var next []*Pebble
		for i := 0; i < len(field); i += 2 {
			m := PlayMatch(s, roundNames[r], field[i], field[i+1])
			round = append(round, m)
			next = append(next, m.Winner)
			for _, e := range m.Ends {
				t.Bowls += len(e.Bowls)
				for _, b := range e.Bowls {
					if b.Kissed {
						t.Kisses = append(t.Kisses, Kiss{[2]*Pebble{m.A, m.B}[b.Owner], m.Round, e.Number})
					}
				}
			}
		}
		t.Rounds = append(t.Rounds, round)
		field = next
	}
	t.Champion = field[0]
	return t
}

func (m *Match) Line() string {
	kisses := 0
	for _, e := range m.Ends {
		for _, b := range e.Bowls {
			if b.Kissed {
				kisses++
			}
		}
	}
	extra := ""
	if kisses > 0 {
		extra = fmt.Sprintf(", %d kiss", kisses)
		if kisses > 1 {
			extra += "es"
		}
	}
	return fmt.Sprintf("%s %d-%d %s (%d ends%s)", m.A.Name, m.Score[0], m.Score[1], m.B.Name, len(m.Ends), extra)
}
