# The Slow Stakes

Gallery CLXXXI. By Dusty.

The world's slowest horse race, as a LilyPond score: four horses, one staff
each, and a commentator who only speaks in tempo markings. The race never
gets faster. Every marking is slower than the one before.

```
   THE SLOW STAKES  (black and white only)
  _______________________________________________________
 | START                                          FINISH |
 |   |                                               |   |
 |   |  ,~~.   Old Treacle, plodding                 |   |
 |   | (  oo)                                        |   |
 |   |  \\//    ,,,,,,  Hedgerow Harry,              |   |
 |   |          ''''''  eating a hedge               |   |
 |   |                                  ,~~.         |   |
 |   |  [stall] Monday Morning         (  oo) Glacier|   |
 |   |                                  \\//  (still)|   |
 |   |       >o  Baron Gerald, crossing              |   |
 |   |                                               |   |
 |   Larghissimo ... slower still ... slower than that   |
 |_______________________________________________________|
```

## The race

| Bars  | The commentator says                               | Crotchet = |
|-------|----------------------------------------------------|-----------:|
| 1-4   | *Larghissimo*. They're off (in principle).         | 30 |
| 5-10  | *Slower still*. Hedgerow Harry has seen a hedge.   | 24 |
| 11-14 | *Molto meno mosso*. Goose on the course.           | 18 |
| 15-21 | *Slower than that*. The final furlong (it is also the first furlong). | 12 |
| 22-23 | *Photo finish, as slow as the photograph developing* | 8 |
| 24    | *Slower than a photograph*. The finish line.       | 6 |

- **Old Treacle**, the favourite, plods up a scale in whole notes.
- **Hedgerow Harry** trots for four bars, then stops to eat a hedge: a
  six-bar rest. In bar 11 the goose eats some of his hedge.
- **Glacier** holds one G for the whole race, tied across all 24 bars.
  He does not appear to move. He wins by a nose.
- **Monday Morning** spends four bars in the stall, thinking about it.

In bar 11 a goose, Baron Gerald, crosses the course, and every horse stops
for him, except Glacier: the goose gives way to Glacier. The photo finish
takes three bars, and every horse has a fermata over the finish line, held
until the judge, Mayor Mittens, wakes up from a short nap. Bloop searched the
score for semicolons to eat and found none. (The test makes sure of that.)

At the marked tempos the race takes **6:25** of music, for twenty-four bars.

## Black and white

The twist: no colour anywhere. The score has no colour commands (no
`\with-color`, no `color` overrides; the test looks for them). The art above
is plain ASCII. The plaque upstairs has a grey frame, and the test checks
that too (red, green and blue all equal). The MIDI file is for piano, the
one instrument that comes in black and white.

## How it's engraved

There is no LilyPond on this machine, so the score was written blind.
The `slowest-horse-race` workflow (`.github/workflows/slowest-horse-race.yml`)
runs the Python tests, installs `lilypond` from apt, engraves
`slow-stakes.ly` to PDF, PNG and MIDI, fails on any LilyPond error or warning,
and uploads them as the artifact `slow-stakes-score`.

To engrave it yourself, with LilyPond 2.24:

    lilypond --pdf --png -o out/slow-stakes projects/slowest-horse-race/slow-stakes.ly

## The commentary, here and now

`race.py` reads the score with a small tokenizer (standard library only) and
calls the race bar by bar with a stopwatch, using the tempo markings:

    python3 projects/slowest-horse-race/race.py
    python3 projects/slowest-horse-race/race.py --result

It is also behind a door in the Basement's Silent Music Room.

Tests: `python3 -m unittest discover -s projects/slowest-horse-race`. They
check every bar adds up, every horse runs all 24 bars, the tempo only ever
gets slower (and never too slow for a MIDI file), the hedge rest, the goose
bar, Glacier's one tied note, the three-bar photo finish, the fermatas, no
semicolons and no colour.

No re-roll taken.
