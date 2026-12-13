package main

// The results card, with its tiny table of contents. The page numbers are line numbers
// of the card itself, worked out after the sections are written, so they are always true.

import (
	"fmt"
	"strings"
)

type section struct {
	title string
	lines []string
}

func short(sha string) string { return sha[:7] }

func sponsorOf(p *Pebble) string {
	s := p.Sponsor.Slug
	if p.Sponsor.Maker != "" {
		s += " (" + p.Sponsor.Maker + ")"
	}
	return s
}

func lumpiness(l float64) string {
	switch {
	case l < 0.8:
		return "nearly round"
	case l < 1.0:
		return "a bit flat"
	case l < 1.2:
		return "knobbly"
	default:
		return "a potato"
	}
}

// sounds is how an end sounds from the bank, one word a bowl.
func sounds(e End, ps [2]*Pebble) string {
	var w []string
	for _, b := range e.Bowls {
		word := "tok"
		switch {
		case b.Ditch:
			word = "plop"
		case b.Kissed:
			word = "KISS"
		}
		w = append(w, word)
	}
	s := strings.Join(w, " ")
	if e.Clacks > 0 {
		s += strings.Repeat(" clack", e.Clacks)
	}
	return s
}

func sections(t *Tournament) []section {
	var out []section

	draw := section{title: "The draw"}
	for i, p := range t.Draw {
		draw.lines = append(draw.lines, fmt.Sprintf("  %d. %-16s %s, sponsored by %s @ %s",
			i+1, p.Name, lumpiness(p.Lumpy), sponsorOf(p), short(p.Sponsor.SHA)))
	}
	draw.lines = append(draw.lines, "  In draw order, in pairs. Seeded by sponsor SHA, lowest first: 1 v 8, 4 v 5, 2 v 7, 3 v 6.")
	out = append(out, draw)

	for r, round := range t.Rounds[:len(t.Rounds)-1] {
		s := section{title: []string{"Quarter-finals", "Semi-finals"}[r]}
		for _, m := range round {
			s.lines = append(s.lines, "  "+m.Line())
		}
		out = append(out, s)
	}

	final := t.Rounds[len(t.Rounds)-1][0]
	fs := section{title: "The final, end by end"}
	ps := [2]*Pebble{final.A, final.B}
	run := [2]int{}
	for _, e := range final.Ends {
		res := "dead end (all in the ditch), nobody scores"
		if e.Winner >= 0 {
			run[e.Winner] += e.Shots
			res = fmt.Sprintf("%s %d", ps[e.Winner].Name, e.Shots)
			if e.Measured {
				res += ", Baron Gerald measures with his neck"
			}
		}
		fs.lines = append(fs.lines, fmt.Sprintf("  end %-2d jack %.2f m  %-30s %s  (%d-%d)",
			e.Number, e.JackY/100, sounds(e, ps), res, run[0], run[1]))
	}
	fs.lines = append(fs.lines, fmt.Sprintf("  %s wins the Gravel Cup, %d-%d.", final.Winner.Name,
		max(final.Score[0], final.Score[1]), min(final.Score[0], final.Score[1])))
	out = append(out, fs)

	k := section{title: "Kisses and clacks"}
	if len(t.Kisses) == 0 {
		k.lines = append(k.lines, "  No kisses this year. Jack is relieved.")
	}
	for _, x := range t.Kisses {
		k.lines = append(k.lines, fmt.Sprintf("  %-16s kissed the jack, %s, end %d (chalked)", x.Pebble.Name, strings.ToLower(x.Round), x.End))
	}
	clacks := 0
	for _, round := range t.Rounds {
		for _, m := range round {
			for _, e := range m.Ends {
				clacks += e.Clacks
			}
		}
	}
	k.lines = append(k.lines, fmt.Sprintf("  %d bowls in all, %d clacks of pebble on pebble.", t.Bowls, clacks))
	out = append(out, k)
	return out
}

// Card is the whole results card as text.
func Card(t *Tournament, f Fixture) string {
	secs := sections(t)
	recorded := "recorded " + f.Recorded
	if f.Recorded == "live" {
		recorded = "asked just now"
	}
	head := []string{
		"THE GRAVEL CUP: lawn bowls for pebbles                    Gallery CCIII",
		fmt.Sprintf("Drawn from %d commits of %s (GitHub REST API, %s)", len(f.Commits), f.Repo, recorded),
		"",
		"Contents",
	}
	tocAt := len(head)
	head = append(head, make([]string, len(secs))...)
	head = append(head, "")
	var body []string
	for i, s := range secs {
		start := len(head) + len(body) + 1 // 1-based line number of the heading
		dots := strings.Repeat(".", 26-len(s.title))
		head[tocAt+i] = fmt.Sprintf("  %d %s %s %d", i+1, s.title, dots, start)
		body = append(body, fmt.Sprintf("%d. %s", i+1, strings.ToUpper(s.title)))
		body = append(body, s.lines...)
		body = append(body, "")
	}
	body = append(body,
		"Rink 3 m, mat to ditch. Pairs: two bowls a pebble an end, first to 7 shots or 9 ends.",
		"The jack is a marble named Jack. A KISS is a toucher. A plop is the ditch.",
		"Umpire: Baron Gerald (HONK). Commentary: Flutter, who likes the clacks best.")
	return strings.Join(append(head, body...), "\n") + "\n"
}
