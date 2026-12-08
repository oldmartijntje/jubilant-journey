package main

import (
	"fmt"
	"strings"
)

// Paint adds ANSI colour, or nothing at all when colour is off.
type Paint struct{ on bool }

func (p Paint) wrap(code, s string) string {
	if !p.on {
		return s
	}
	return "\x1b[" + code + "m" + s + "\x1b[0m"
}
func (p Paint) bold(s string) string   { return p.wrap("1", s) }
func (p Paint) dim(s string) string    { return p.wrap("2", s) }
func (p Paint) yellow(s string) string { return p.wrap("33", s) }
func (p Paint) cyan(s string) string   { return p.wrap("36", s) }

const blockCell = "###"

// RenderGrid draws the grid in boxes, two text lines per square: the clue
// number on top, the letter (if solved) underneath.
//
//	+---+---+
//	|1  |###|
//	| B |###|
//	+---+---+
func RenderGrid(g *Grid, solved bool, p Paint) string {
	var b strings.Builder
	rule := "+" + strings.Repeat("---+", g.W)
	for r := 0; r < g.H; r++ {
		b.WriteString(p.dim(rule) + "\n")
		top, bottom := p.dim("|"), p.dim("|")
		for c := 0; c < g.W; c++ {
			ch := g.Cells[r][c]
			if ch == 0 {
				top += p.dim(blockCell) + p.dim("|")
				bottom += p.dim(blockCell) + p.dim("|")
				continue
			}
			num := "   "
			if n := g.NumberAt(r, c); n > 0 {
				num = p.yellow(fmt.Sprintf("%-3d", n))
			}
			letter := "   "
			if solved {
				letter = " " + p.bold(string(ch)) + " "
			}
			top += num + p.dim("|")
			bottom += letter + p.dim("|")
		}
		b.WriteString(top + "\n" + bottom + "\n")
	}
	b.WriteString(p.dim(rule) + "\n")
	return b.String()
}

// RenderClues lists Across then Down, with the length in brackets.
func RenderClues(g *Grid, p Paint) string {
	var b strings.Builder
	for _, d := range []Dir{Across, Down} {
		b.WriteString("\n" + p.bold(strings.ToUpper(d.String())) + "\n")
		for _, w := range g.Words {
			if w.Dir == d {
				fmt.Fprintf(&b, "  %s %s (%d)\n", p.yellow(fmt.Sprintf("%2d", w.Number)), w.Clue, len(w.Answer))
			}
		}
	}
	return b.String()
}

// Render is the whole --print (or --solve) page.
func Render(g *Grid, seed int64, solved bool, p Paint) string {
	var b strings.Builder
	title := "THE LOST PROPERTY CROSSWORD"
	if solved {
		title += " (the answers, from Mrs Quireworth's ledger)"
	}
	b.WriteString(p.bold(title) + "\n")
	b.WriteString(p.dim(fmt.Sprintf("Gallery CXLIII · seed %d · %d x %d · %d words, %d crossings · compiled by Dusty",
		seed, g.W, g.H, len(g.Words), g.Crossings())) + "\n\n")
	b.WriteString(RenderGrid(g, solved, p))
	b.WriteString(RenderClues(g, p))
	b.WriteString("\n")
	if solved {
		b.WriteString(p.cyan("All items returned to their owners. Bloop has been asked to give back the semicolon.") + "\n")
	} else {
		b.WriteString(p.cyan("Answers: --solve. Fill it in live: --play. Unclaimed letters go to Mrs Quireworth after 30 days.") + "\n")
	}
	return b.String()
}
