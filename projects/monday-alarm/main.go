// The Monday Alarm: a bedside alarm clock's guilt about Mondays, in a
// terminal, with the mouse, in binary. Go standard library only.
package main

import (
	"flag"
	"fmt"
	"os"
)

func main() {
	reader := flag.Bool("reader", false, "plain lines, decoded, for screen readers and pipes")
	walk := flag.Bool("walk", false, "a morning walked through, in plain lines")
	binary := flag.Bool("binary", false, "with --reader or --walk: keep the clock's words in binary")
	flag.Parse()
	color := os.Getenv("NO_COLOR") == ""

	switch {
	case *walk:
		RunWalk(os.Stdout, *binary)
	case *reader || !isTerminal(os.Stdin) || !isTerminal(os.Stdout) || os.Getenv("TERM") == "dumb":
		RunReader(os.Stdin, os.Stdout, *binary)
	default:
		m, err := RunTUI(os.Stdin, os.Stdout, color)
		if err != nil {
			fmt.Fprintln(os.Stderr, err)
			os.Exit(1)
		}
		switch {
		case m.Up:
			fmt.Println("You got up. The clock is very proud of you, and very sorry.")
		default:
			fmt.Println("You left the clock ringing (silently). It understands. It is Monday.")
		}
	}
}
