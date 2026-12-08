package main

import (
	"math/rand"
	"sort"
)

// Dir is a direction: Across or Down.
type Dir int

const (
	Across Dir = iota
	Down
)

func (d Dir) String() string {
	if d == Across {
		return "Across"
	}
	return "Down"
}

// step is how far one letter moves you in a direction.
func step(d Dir) (dr, dc int) {
	if d == Across {
		return 0, 1
	}
	return 1, 0
}

// Placement is a word sitting in the grid.
type Placement struct {
	Entry
	Row, Col int
	Dir      Dir
	Number   int // the little clue number, set by Number()
}

// Grid is the puzzle. Cells holds letters, 0 for a blocked (black) square.
type Grid struct {
	H, W  int
	Cells [][]byte
	used  [][][2]bool // used[r][c][dir]: a word in that direction passes here
	Words []Placement
}

func NewGrid(h, w int) *Grid {
	g := &Grid{H: h, W: w, Cells: make([][]byte, h), used: make([][][2]bool, h)}
	for r := range g.Cells {
		g.Cells[r] = make([]byte, w)
		g.used[r] = make([][2]bool, w)
	}
	return g
}

// At is the letter at (r, c), or 0 when blocked or off the edge.
func (g *Grid) At(r, c int) byte {
	if r < 0 || c < 0 || r >= g.H || c >= g.W {
		return 0
	}
	return g.Cells[r][c]
}

// Fits says whether word can go at (r, c) in direction d, and how many
// existing letters it would cross. The rules, which the tests check:
//   - it stays inside the grid;
//   - the squares just before and just after it are empty (no run-ons);
//   - every letter it shares agrees, and belongs to a word in the other direction;
//   - every new letter has empty squares on both sides across the word's path,
//     so no accidental two-letter words like "XQ" grow sideways;
//   - it adds at least one new letter.
func (g *Grid) Fits(word string, r, c int, d Dir) (crossings int, ok bool) {
	dr, dc := step(d)
	n := len(word)
	er, ec := r+dr*(n-1), c+dc*(n-1)
	if r < 0 || c < 0 || er >= g.H || ec >= g.W {
		return 0, false
	}
	if g.At(r-dr, c-dc) != 0 || g.At(er+dr, ec+dc) != 0 {
		return 0, false
	}
	fresh := 0
	for i := 0; i < n; i++ {
		rr, cc := r+dr*i, c+dc*i
		if ch := g.Cells[rr][cc]; ch != 0 {
			if ch != word[i] || g.used[rr][cc][d] {
				return 0, false
			}
			crossings++
			continue
		}
		fresh++
		// the perpendicular step is (dc, dr)
		if g.At(rr+dc, cc+dr) != 0 || g.At(rr-dc, cc-dr) != 0 {
			return 0, false
		}
	}
	if fresh == 0 {
		return 0, false
	}
	return crossings, true
}

// Place writes the word in. Call Fits first.
func (g *Grid) Place(e Entry, r, c int, d Dir) {
	dr, dc := step(d)
	for i := 0; i < len(e.Answer); i++ {
		rr, cc := r+dr*i, c+dc*i
		g.Cells[rr][cc] = e.Answer[i]
		g.used[rr][cc][d] = true
	}
	g.Words = append(g.Words, Placement{Entry: e, Row: r, Col: c, Dir: d})
}

type spot struct {
	r, c  int
	d     Dir
	cross int
}

// bestSpot finds the spot with the most crossings (at least one), breaking
// ties towards the middle of the grid and then by the dice.
func (g *Grid) bestSpot(word string, rng *rand.Rand) (spot, bool) {
	var best []spot
	bestScore := -1 << 30
	for d := Across; d <= Down; d++ {
		for r := 0; r < g.H; r++ {
			for c := 0; c < g.W; c++ {
				x, ok := g.Fits(word, r, c, d)
				if !ok || x == 0 {
					continue
				}
				dr, dc := step(d)
				mr, mc := 2*r+dr*(len(word)-1), 2*c+dc*(len(word)-1) // twice the middle
				dist := abs(mr-(g.H-1)) + abs(mc-(g.W-1))
				score := x*100 - dist
				if score > bestScore {
					bestScore, best = score, best[:0]
				}
				if score == bestScore {
					best = append(best, spot{r, c, d, x})
				}
			}
		}
	}
	if len(best) == 0 {
		return spot{}, false
	}
	return best[rng.Intn(len(best))], true
}

func abs(x int) int {
	if x < 0 {
		return -x
	}
	return x
}

// Options for Build.
type Options struct {
	Size     int // the field is Size x Size before cropping
	MaxWords int
	Attempts int
}

var DefaultOptions = Options{Size: 13, MaxWords: 16, Attempts: 120}

// Build makes a crossword from the pool. The same seed always gives the same
// puzzle. It tries many shuffles and keeps the one with the most words and
// crossings in the least space, then crops it and numbers it.
func Build(pool []Entry, seed int64, o Options) *Grid {
	rng := rand.New(rand.NewSource(seed))
	var best *Grid
	bestScore := -1 << 30
	for a := 0; a < o.Attempts; a++ {
		g := attempt(pool, rng, o)
		if s := g.score(); s > bestScore {
			best, bestScore = g, s
		}
	}
	best = best.Crop()
	best.Number()
	return best
}

func attempt(pool []Entry, rng *rand.Rand, o Options) *Grid {
	type keyed struct {
		e Entry
		k float64
	}
	order := make([]keyed, 0, len(pool))
	for _, e := range pool {
		if len(e.Answer) > o.Size {
			continue
		}
		// long words first, mostly: they make a better skeleton
		order = append(order, keyed{e, float64(len(e.Answer)) + rng.Float64()*5})
	}
	sort.SliceStable(order, func(i, j int) bool { return order[i].k > order[j].k })

	g := NewGrid(o.Size, o.Size)
	first := order[0].e
	d := Dir(rng.Intn(2))
	mid := o.Size / 2
	start := (o.Size - len(first.Answer)) / 2
	if d == Across {
		g.Place(first, mid, start, Across)
	} else {
		g.Place(first, start, mid, Down)
	}
	waiting := make([]Entry, 0, len(order)-1)
	for _, k := range order[1:] {
		waiting = append(waiting, k.e)
	}
	// keep sweeping the waiting list: a word that didn't fit earlier may
	// fit once its friends have arrived
	for progress := true; progress && len(g.Words) < o.MaxWords; {
		progress = false
		rest := waiting[:0]
		for _, e := range waiting {
			if len(g.Words) >= o.MaxWords {
				rest = append(rest, e)
				continue
			}
			if s, ok := g.bestSpot(e.Answer, rng); ok {
				g.Place(e, s.r, s.c, s.d)
				progress = true
			} else {
				rest = append(rest, e)
			}
		}
		waiting = rest
	}
	return g
}

// Crossings counts squares shared by an Across and a Down word.
func (g *Grid) Crossings() int {
	n := 0
	for r := range g.used {
		for c := range g.used[r] {
			if g.used[r][c][Across] && g.used[r][c][Down] {
				n++
			}
		}
	}
	return n
}

func (g *Grid) score() int {
	r0, c0, r1, c1 := g.bounds()
	h, w := r1-r0+1, c1-c0+1
	return len(g.Words)*1000 + g.Crossings()*60 - h*w - 8*abs(h-w)
}

func (g *Grid) bounds() (r0, c0, r1, c1 int) {
	r0, c0, r1, c1 = g.H, g.W, -1, -1
	for r := 0; r < g.H; r++ {
		for c := 0; c < g.W; c++ {
			if g.Cells[r][c] != 0 {
				r0, c0 = min(r0, r), min(c0, c)
				r1, c1 = max(r1, r), max(c1, c)
			}
		}
	}
	return
}

// Crop trims the empty border off.
func (g *Grid) Crop() *Grid {
	r0, c0, r1, c1 := g.bounds()
	n := NewGrid(r1-r0+1, c1-c0+1)
	for r := 0; r < n.H; r++ {
		copy(n.Cells[r], g.Cells[r+r0][c0:c1+1])
		copy(n.used[r], g.used[r+r0][c0:c1+1])
	}
	for _, p := range g.Words {
		p.Row -= r0
		p.Col -= c0
		n.Words = append(n.Words, p)
	}
	return n
}

// Number hands out clue numbers in reading order, the newspaper way: a square
// that starts any word gets the next number, and both its words share it.
// Words are then sorted Across first, by number.
func (g *Grid) Number() {
	starts := map[[2]int]int{}
	next := 1
	for r := 0; r < g.H; r++ {
		for c := 0; c < g.W; c++ {
			for _, p := range g.Words {
				if p.Row == r && p.Col == c {
					if _, ok := starts[[2]int{r, c}]; !ok {
						starts[[2]int{r, c}] = next
						next++
					}
				}
			}
		}
	}
	for i := range g.Words {
		g.Words[i].Number = starts[[2]int{g.Words[i].Row, g.Words[i].Col}]
	}
	sort.SliceStable(g.Words, func(i, j int) bool {
		a, b := g.Words[i], g.Words[j]
		if a.Dir != b.Dir {
			return a.Dir < b.Dir
		}
		return a.Number < b.Number
	})
}

// NumberAt is the clue number printed in square (r, c), or 0.
func (g *Grid) NumberAt(r, c int) int {
	for _, p := range g.Words {
		if p.Row == r && p.Col == c {
			return p.Number
		}
	}
	return 0
}
