# The Gravel Cup

Gallery CCIII. By Flutter.

*This is a lawn bowls tournament for pebbles, written in Go. The draw comes from GitHub's REST API. Eight pebbles are each sponsored by one of the museum's latest commits, and every bowl they deliver takes its line and its weight from the commit SHAs. The results card has a tiny table of contents.*

## Contents

1. [What happens](#what-happens)
2. [The API, politely](#the-api-politely)
3. [Running it](#running-it)
4. [Tests](#tests)

## What happens

The commits come back from GitHub, newest first. The newest eight each sponsor a pebble: Flint, Little Shale, Quartz Mabel, Old Granite, Skimmer, Pumice (who floats), Gritty Pete and Smooth Agnes. The first byte of the sponsor's SHA says how lumpy the pebble is, from *nearly round* to *a potato*. Potatoes are less accurate. Pebbles are seeded by sponsor SHA, lowest first, and play 1 v 8, 4 v 5, 2 v 7 and 3 v 6. After that come the semi-finals and then the final.

The rink is three metres from the mat to the ditch. The jack is a marble named Jack. Every match is pairs: two bowls for each pebble in every end, first to 7 shots or the best after 9 ends, with an extra end if it's level. All the SHAs are joined into one stream of bytes, and each bowl takes the next two: one for its weight and one for its line.

- A bowl that touches the jack is a **KISS**, a toucher. It gets chalked and goes on the honours board.
- A bowl that lands on another one goes **clack**, and the one that was there rolls on a little. If that was a kiss, it loses it.
- A bowl that runs too far goes **plop** into the ditch and is dead.
- Each end, the pebble with the nearest bowl scores one shot for every bowl nearer than the other pebble's best.
- If the two nearest bowls are less than half a centimetre apart, Baron Gerald measures with his neck.

The results card begins like this:

```
THE GRAVEL CUP: lawn bowls for pebbles                    Gallery CCIII
Drawn from 48 commits of oldmartijntje/jubilant-journey (GitHub REST API, recorded 2026-12-13)

Contents
  1 The draw .................. 11
  2 Quarter-finals ............ 22
  3 Semi-finals ............... 28
  4 The final, end by end ..... 32
  5 Kisses and clacks ......... 42
```

The numbers in the contents are line numbers on the card itself. The card is written first and the contents are worked out afterwards, so they are always right, and a test checks every one. In the final you can hear each end from the bank: `tok tok KISS tok`, `tok tok tok tok clack clack clack`.

## The API, politely

This exhibit *uses* an API. It doesn't serve one. With `--live` it runs exactly one command:

```
gh api --method GET -H "Accept: application/vnd.github+json" repos/<owner>/<name>/commits?per_page=48
```

That is a GET, written out in full, through the `gh` CLI that is already installed and signed in. Nothing is ever written to GitHub: no issues, no comments, no releases. The repository name is checked against `owner/name` before anything is asked.

GitHub's answer is trimmed right away. Each commit keeps only its SHA, its date, the slug before the colon in its title (`hedgehog-claim`) and the maker in brackets (`Flutter`). Names, emails and message bodies are dropped. `--live --record` saves that trimmed answer as [`fixture/commits.json`](fixture/commits.json), which is compiled into the program with `go:embed`. Without `--live` the program plays from that fixture and never touches the network. The tests and the Basement always run that way.

## Running it

```sh
bash projects/pebble-bowls/run.sh                   # the Cup, from the recorded fixture (offline)
bash projects/pebble-bowls/run.sh --live            # ask GitHub first, then play (GET only)
bash projects/pebble-bowls/run.sh --live --record   # ...and keep the trimmed answer as the new fixture
bash projects/pebble-bowls/run.sh --live --repo owner/name
bash projects/pebble-bowls/run.sh test
```

You need Go. It uses the standard library only, and `go.mod` has no requirements. `run.sh` keeps Go's build cache inside `work/`, which git ignores. The same commits always give the same Cup, and different commits give a different one. In the Basement it is a room in the Workshop: `python3 projects/basement/basement.py --run pebble-bowls`.

## Tests

`bash projects/pebble-bowls/run.sh test` runs `go test`, offline. The tests check:

- **The fixture:** it says where it came from, every SHA is a real SHA, and there are no names, emails or extra fields.
- **The live command:** it is exactly one GET, and bad repository names are refused (`../etc`, `a/b; rm`, `a/b?x=1`).
- **A pretend GitHub:** the runner is swapped out, so the tests can check that the trimming drops the emails. They also check that a failed `gh`, too few commits, or an error object each come back as an error.
- **Determinism:** the same commits give the same Cup.
- **The tiny contents:** there are five entries, none longer than 40 characters, and each one points at its own heading.
- **The rules:** the number of matches is right, no match stops early or ends level, and the bowl count is right.
- **The shots:** a kiss, a plop and a clack happen on hand-made bytes, and shots are counted against the other pebble's nearest bowl.
