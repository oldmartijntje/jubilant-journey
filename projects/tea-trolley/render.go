package main

// Paint: ANSI colours for terminals, plain text for everyone else.

import (
	"fmt"
	"strings"
	"time"
)

const (
	reset   = "\x1b[0m"
	bold    = "\x1b[1m"
	dim     = "\x1b[2m"
	italic  = "\x1b[3m"
	red     = "\x1b[31m"
	green   = "\x1b[32m"
	yellow  = "\x1b[33m"
	blue    = "\x1b[34m"
	magenta = "\x1b[35m"
	cyan    = "\x1b[36m"
	white   = "\x1b[37m"
	grey    = "\x1b[90m"
	brown   = "\x1b[38;5;130m"
	gold    = "\x1b[38;5;220m"
	pink    = "\x1b[38;5;211m"
)

// Paint builds a response, colouring only when asked to.
type Paint struct {
	color bool
	b     strings.Builder
}

func (p *Paint) c(codes string, s string) string {
	if !p.color || codes == "" {
		return s
	}
	return codes + s + reset
}

func (p *Paint) line(parts ...string) {
	for _, s := range parts {
		p.b.WriteString(s)
	}
	p.b.WriteString("\n")
}

func (p *Paint) f(format string, a ...any) { p.line(fmt.Sprintf(format, a...)) }

func (p *Paint) String() string { return p.b.String() }

// steam frames drift with the clock, so every curl gets slightly different steam
var steamFrames = [][]string{
	{
		`              (   )   (    )`,
		`               ) (   )    (`,
		`              (   ) (   ) )`,
	},
	{
		`               )  (    )  (`,
		`              (    )  (    )`,
		`               )  (  )   (`,
	},
	{
		`              (  (    ) )`,
		`               )  ) (   (`,
		`              (  (   )  )`,
	},
}

func (p *Paint) trolley(now time.Time, open bool) {
	frame := steamFrames[now.Second()%len(steamFrames)]
	if !open {
		frame = []string{`                  z`, `                 z`, `                Z   (the urn is asleep)`}
	}
	for _, s := range frame {
		p.line(p.c(grey, s))
	}
	cup := p.c(cyan, `│`) + p.c(yellow, `~`) + p.c(cyan, `│D`)
	p.line(p.c(gold, `           .----------------------------.`))
	p.line(p.c(gold, `           |`), p.c(bold+pink, `   THE MUSEUM TEA TROLLEY   `), p.c(gold, `|`))
	p.line(p.c(gold, `           '-----+----------------+-----'`))
	p.line(p.c(brown, `     ╔═══════════╧════════════════╧════════════╗`))
	p.line(p.c(brown, `     ║`), p.c(cyan, `  ┌─┐  ┌─┐  ┌─┐  ┌─┐`), p.c(white, `      .-----.`), p.c(brown, `        ║`))
	p.line(p.c(brown, `     ║`), `  `, cup, ` `, cup, ` `, cup, ` `, cup, p.c(white, `     ( URN )`), p.c(brown, `        ║`))
	p.line(p.c(brown, `     ║`), p.c(cyan, `  └─┘  └─┘  └─┘  └─┘`), p.c(white, `      '-+-+-'`), p.c(brown, `        ║`))
	p.line(p.c(brown, `     ╠═════════════════════════════════════════╣`))
	p.line(p.c(brown, `     ║`), p.c(gold, `  (::) (::) (::) (::)`), `  `, p.c(italic+grey, `biscuits (ish)`), p.c(brown, `    ║`))
	p.line(p.c(brown, `     ╚══╤═══════════════════════════════════╤══╝`))
	p.line(p.c(grey, `       (O)`+strings.Repeat(" ", 33)+`(O)`))
}

func fmtDur(d time.Duration) string {
	d = d.Round(time.Minute)
	if d < time.Minute {
		return "under a minute"
	}
	h, m := int(d.Hours()), int(d.Minutes())%60
	switch {
	case h == 0 && m == 1:
		return "1 minute"
	case h == 0:
		return fmt.Sprintf("%d minutes", m)
	case m == 0:
		return fmt.Sprintf("%dh", h)
	default:
		return fmt.Sprintf("%dh %02dm", h, m)
	}
}

func stars(p *Paint, n int) string {
	return p.c(gold, strings.Repeat("★", n)) + p.c(grey, strings.Repeat("☆", 5-n))
}

func names(rs []Resident) string {
	ns := make([]string, len(rs))
	for i, r := range rs {
		ns[i] = r.Name
	}
	switch len(ns) {
	case 0:
		return "nobody"
	case 1:
		return ns[0]
	}
	return strings.Join(ns[:len(ns)-1], ", ") + " and " + ns[len(ns)-1]
}
