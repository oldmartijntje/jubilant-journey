// The Gravel Cup: a lawn bowls tournament for pebbles, drawn from GitHub's REST API.
// Gallery CCIII. By Flutter. Go standard library only.
//
//	go run .                 the tournament, from the recorded fixture (offline)
//	go run . --live          ask GitHub for this repository's latest commits first (GET only)
//	go run . --live --record also save the trimmed answer as fixture/commits.json
//	go run . --repo owner/name --live
package main

import (
	"encoding/json"
	"flag"
	"fmt"
	"os"
	"strings"
)

const defaultRepo = "oldmartijntje/jubilant-journey"

func main() {
	live := flag.Bool("live", false, "ask the GitHub API (GET, read-only) instead of the recorded fixture")
	record := flag.Bool("record", false, "with --live: save the trimmed answer to fixture/commits.json")
	repo := flag.String("repo", "", "owner/name (default: the one in the fixture)")
	flag.Parse()

	f, err := Recorded()
	if err != nil && !*live {
		fmt.Fprintln(os.Stderr, "the fixture is unreadable (try --live --record):", err)
		os.Exit(1)
	}
	if *repo == "" {
		*repo = f.Repo
	}
	if *repo == "" {
		*repo = defaultRepo
	}
	if *record && !*live {
		fmt.Fprintln(os.Stderr, "--record only makes sense with --live")
		os.Exit(2)
	}
	if *live {
		fmt.Fprintln(os.Stderr, "Asking GitHub, politely (GET "+Endpoint(*repo)+") ...")
		lf, err := Live(*repo, realRunner)
		if err != nil {
			fmt.Fprintln(os.Stderr, err)
			os.Exit(1)
		}
		lf.Recorded = "live"
		if *record {
			lf.Recorded = strings.SplitN(lf.Commits[0].Date, "T", 2)[0]
			out, _ := json.MarshalIndent(lf, "", "  ")
			if err := os.WriteFile("fixture/commits.json", append(out, '\n'), 0o644); err != nil {
				fmt.Fprintln(os.Stderr, "could not record (run it from projects/pebble-bowls):", err)
				os.Exit(1)
			}
			fmt.Fprintln(os.Stderr, "Recorded fixture/commits.json.")
		}
		f = lf
	}
	fmt.Print(Card(Play(f.Commits), f))
}
