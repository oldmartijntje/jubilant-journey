package main

import (
	"strconv"
	"strings"
	"testing"
)

var testSeeds = func() []int64 {
	s := []int64{0, 1, 2, 3, 7, 42, 143, 20261208, 20261225, -5}
	for i := int64(100); i < 140; i++ {
		s = append(s, i*7919)
	}
	return s
}()

// runs finds every horizontal and vertical stretch of 2+ letters.
func runs(g *Grid) map[string]bool {
	found := map[string]bool{}
	for _, d := range []Dir{Across, Down} {
		dr, dc := step(d)
		for r := 0; r < g.H; r++ {
			for c := 0; c < g.W; c++ {
				if g.Cells[r][c] == 0 || g.At(r-dr, c-dc) != 0 {
					continue
				}
				var w []byte
				for rr, cc := r, c; g.At(rr, cc) != 0; rr, cc = rr+dr, cc+dc {
					w = append(w, g.Cells[rr][cc])
				}
				if len(w) >= 2 {
					found[d.String()+" "+itoa(r)+","+itoa(c)+" "+string(w)] = true
				}
			}
		}
	}
	return found
}

func itoa(n int) string { return strconv.Itoa(n) }

func TestPoolIsTidy(t *testing.T) {
	seen := map[string]bool{}
	for _, e := range Pool {
		if seen[e.Answer] {
			t.Errorf("%s is in the pool twice", e.Answer)
		}
		seen[e.Answer] = true
		for _, ch := range e.Answer {
			if ch < 'A' || ch > 'Z' {
				t.Errorf("%q has a %q in it; answers are A-Z only", e.Answer, ch)
			}
		}
		if e.Clue == "" {
			t.Errorf("%s has no clue", e.Answer)
		}
		for _, o := range Pool {
			if o.Answer != e.Answer && strings.Contains(o.Answer, e.Answer) {
				t.Errorf("%s hides inside %s", e.Answer, o.Answer)
			}
		}
	}
}

// The heart of it: every run of letters in the grid is exactly one of the
// placed words, so there are no illegal adjacencies and no accidental words.
func TestNoIllegalAdjacencies(t *testing.T) {
	for _, seed := range testSeeds {
		g := Build(Pool, seed, DefaultOptions)
		want := map[string]bool{}
		for _, p := range g.Words {
			want[p.Dir.String()+" "+itoa(p.Row)+","+itoa(p.Col)+" "+p.Answer] = true
		}
		got := runs(g)
		for k := range got {
			if !want[k] {
				t.Errorf("seed %d: stray run %s\n%s", seed, k, RenderGrid(g, true, Paint{}))
			}
		}
		for k := range want {
			if !got[k] {
				t.Errorf("seed %d: placed word %s isn't a clean run in the grid", seed, k)
			}
		}
	}
}

func TestWordsCrossCorrectly(t *testing.T) {
	for _, seed := range testSeeds {
		g := Build(Pool, seed, DefaultOptions)
		if g.H > 13 || g.W > 13 || g.H < 5 || g.W < 5 {
			t.Errorf("seed %d: grid is %dx%d", seed, g.W, g.H)
		}
		if len(g.Words) < 10 {
			t.Errorf("seed %d: only %d words", seed, len(g.Words))
		}
		owner := map[[2]int][]Placement{}
		seen := map[string]bool{}
		for _, p := range g.Words {
			if seen[p.Answer] {
				t.Errorf("seed %d: %s used twice", seed, p.Answer)
			}
			seen[p.Answer] = true
			dr, dc := step(p.Dir)
			for i := range p.Answer {
				r, c := p.Row+dr*i, p.Col+dc*i
				if g.At(r, c) != p.Answer[i] {
					t.Errorf("seed %d: %s letter %d is %q in the grid", seed, p.Answer, i, g.At(r, c))
				}
				owner[[2]int{r, c}] = append(owner[[2]int{r, c}], p)
			}
		}
		crossings := 0
		for at, ps := range owner {
			switch {
			case len(ps) > 2:
				t.Errorf("seed %d: %d words share square %v", seed, len(ps), at)
			case len(ps) == 2:
				crossings++
				if ps[0].Dir == ps[1].Dir {
					t.Errorf("seed %d: %s and %s overlap in the same direction", seed, ps[0].Answer, ps[1].Answer)
				}
			}
		}
		if crossings != g.Crossings() {
			t.Errorf("seed %d: counted %d crossings, grid says %d", seed, crossings, g.Crossings())
		}
		// every square is in some word, and the whole thing is one piece
		for r := 0; r < g.H; r++ {
			for c := 0; c < g.W; c++ {
				if g.Cells[r][c] != 0 && len(owner[[2]int{r, c}]) == 0 {
					t.Errorf("seed %d: orphan letter at %d,%d", seed, r, c)
				}
			}
		}
		if !connected(g) {
			t.Errorf("seed %d: the grid is in more than one piece", seed)
		}
	}
}

func connected(g *Grid) bool {
	total, start := 0, [2]int{-1, -1}
	for r := 0; r < g.H; r++ {
		for c := 0; c < g.W; c++ {
			if g.Cells[r][c] != 0 {
				total++
				start = [2]int{r, c}
			}
		}
	}
	seen := map[[2]int]bool{start: true}
	stack := [][2]int{start}
	for len(stack) > 0 {
		p := stack[len(stack)-1]
		stack = stack[:len(stack)-1]
		for _, d := range [][2]int{{0, 1}, {1, 0}, {0, -1}, {-1, 0}} {
			q := [2]int{p[0] + d[0], p[1] + d[1]}
			if g.At(q[0], q[1]) != 0 && !seen[q] {
				seen[q] = true
				stack = append(stack, q)
			}
		}
	}
	return len(seen) == total
}

func TestNumbering(t *testing.T) {
	for _, seed := range testSeeds {
		g := Build(Pool, seed, DefaultOptions)
		next := 1
		for r := 0; r < g.H; r++ {
			for c := 0; c < g.W; c++ {
				if n := g.NumberAt(r, c); n != 0 {
					if n != next {
						t.Fatalf("seed %d: square %d,%d is numbered %d, expected %d", seed, r, c, n, next)
					}
					next++
				}
			}
		}
		for i := 1; i < len(g.Words); i++ {
			a, b := g.Words[i-1], g.Words[i]
			if a.Dir > b.Dir || (a.Dir == b.Dir && a.Number >= b.Number) {
				t.Errorf("seed %d: clues out of order: %d %s before %d %s", seed, a.Number, a.Dir, b.Number, b.Dir)
			}
		}
	}
}

func TestFitsRules(t *testing.T) {
	// a 7x7 field with MOTH across row 3, columns 1 to 4
	g := NewGrid(7, 7)
	g.Place(Entry{Answer: "MOTH"}, 3, 1, Across)
	check := func(word string, r, c int, d Dir, want bool, wantCross int) {
		t.Helper()
		x, ok := g.Fits(word, r, c, d)
		if ok != want || (ok && x != wantCross) {
			t.Errorf("Fits(%s, %d, %d, %s) = %d, %v; want %d, %v\n%s", word, r, c, d, x, ok, wantCross, want, RenderGrid(g, true, Paint{}))
		}
	}
	check("TEA", 3, 3, Down, true, 1)            // crosses the T of MOTH
	check("TEA", 2, 3, Down, false, 0)           // E would land on the T
	check("SOCK", 2, 2, Down, true, 1)           // O on O
	check("MOTHS", 3, 1, Across, false, 0)       // swallows MOTH in the same direction
	check("HONK", 3, 5, Across, false, 0)        // runs on: MOTHHONK
	check("TEA", 0, 1, Down, false, 0)           // runs on into the M below: TEAM
	check("WICK", 4, 1, Across, false, 0)        // lies flat against MOTH
	check("BELL", 4, 0, Down, false, 0)          // off the bottom edge
	check("TOOLONGWORD", 0, 0, Across, false, 0) // off the side
	check("BELL", 0, 6, Down, true, 0)           // legal but lonely: Build insists on a crossing
	check("TEA", 4, 5, Down, true, 0)            // touching H only at a corner is allowed

	g.Place(Entry{Answer: "TEA"}, 3, 3, Down)
	check("SEA", 4, 2, Across, false, 0)  // S would sit under the O: an accidental "OS"
	check("PEA", 4, 2, Across, false, 0)  // same, and E on E doesn't excuse it
	check("BEE", 4, 3, Across, false, 0)  // B on the E of TEA: wrong letter
	check("SEAL", 5, 1, Across, true, 1)  // the A of TEA is shared
	check("MOTH", 3, 1, Across, false, 0) // nothing new to add
}
