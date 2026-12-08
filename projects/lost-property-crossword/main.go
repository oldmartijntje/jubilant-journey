// The Lost Property Crossword (Gallery CXLIII): a little crossword built from
// whatever got handed in at the Sandbox Museum's lost property desk.
// Go standard library only. Compiled by Dusty, a sensible moth.
package main

import (
	"flag"
	"fmt"
	"os"
	"strconv"
	"time"
)

func main() {
	os.Exit(run(os.Args[1:]))
}

func run(args []string) int {
	fs := flag.NewFlagSet("lost-property-crossword", flag.ContinueOnError)
	print := fs.Bool("print", false, "print the empty grid and the clues (the default)")
	solve := fs.Bool("solve", false, "print the filled-in grid")
	play := fs.Bool("play", false, "fill it in, live, in your terminal")
	seedFlag := fs.String("seed", "", "puzzle number (default: today's date, e.g. 20261208)")
	noColour := fs.Bool("no-colour", false, "no colour, even on a terminal (NO_COLOR works too)")
	fs.Usage = func() {
		fmt.Fprintln(fs.Output(), "The Lost Property Crossword, Gallery CXLIII.\n\nusage: lost-property-crossword [--print | --solve | --play] [--seed N] [--no-colour]")
		fs.PrintDefaults()
	}
	if err := fs.Parse(args); err != nil {
		if err == flag.ErrHelp {
			return 0
		}
		return 2
	}
	if fs.NArg() > 0 {
		fmt.Fprintf(os.Stderr, "lost-property-crossword: unexpected %q (try --help)\n", fs.Arg(0))
		return 2
	}
	_ = print

	seed, err := pickSeed(*seedFlag, time.Now())
	if err != nil {
		fmt.Fprintln(os.Stderr, "lost-property-crossword:", err)
		return 2
	}
	g := Build(Pool, seed, DefaultOptions)
	paint := Paint{on: wantColour(*noColour)}

	if *play {
		if err := Play(g, seed); err != nil {
			fmt.Fprintln(os.Stderr, "lost-property-crossword:", err)
			return 1
		}
		return 0
	}
	fmt.Print(Render(g, seed, *solve, paint))
	return 0
}

// pickSeed: --seed N, or today's date as a number, so everyone gets the same
// puzzle on the same day.
func pickSeed(s string, now time.Time) (int64, error) {
	if s == "" {
		n, _ := strconv.ParseInt(now.Format("20060102"), 10, 64)
		return n, nil
	}
	n, err := strconv.ParseInt(s, 10, 64)
	if err != nil {
		return 0, fmt.Errorf("--seed wants a whole number, not %q", s)
	}
	return n, nil
}

// wantColour: only on a real terminal, and never when NO_COLOR is set.
func wantColour(noColour bool) bool {
	if noColour || os.Getenv("NO_COLOR") != "" || os.Getenv("TERM") == "dumb" {
		return false
	}
	fi, err := os.Stdout.Stat()
	return err == nil && fi.Mode()&os.ModeCharDevice != 0
}
