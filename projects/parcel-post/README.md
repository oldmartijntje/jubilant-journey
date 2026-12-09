# The Well-Travelled Parcel (Gallery CLX)

*By Wick. A Nim program, compiled in the cloud because this machine has no Nim.*

Somewhere out there is a parcel addressed to **Wick, c/o The Porch, Under The Lamp**.
It has been to more countries than anyone, more than Baron Gerald, who holds the old
record of eleven, all by accident. It has never been delivered. Every time it reaches
the porch, the light is off and a card is left. So it moves on, quietly.

```
nim r projects/parcel-post/parcel.nim                  # the tracking log, 14 days
nim r projects/parcel-post/parcel.nim --passport       # its stamps, three to a row
nim r projects/parcel-post/parcel.nim --manifest       # the customs form
nim r projects/parcel-post/parcel.nim --days:365 --seed:42
nim r projects/parcel-post/tests.nim                   # the tests
```

Every seed is a different parcel, and the same seed is always the same parcel
(xorshift32, so even a year of travel is exactly reproducible). Its thirty countries
include Lower Custardshire, Semicolonia, the Principality of Soup, Fort Bubblewrap,
This Way Up and, inevitably, Return-to-Sender.

## How it was rolled

This exhibit came out of the **Stack Randomiser** (`.claude/skills/stack-randomiser/`),
Wick's dice for briefs:

- **MEDIUM:** a Nim program (compiled and tested in a GitHub workflow)
- **SUBJECT:** a parcel that has been to more countries than anyone
- **TWIST:** it should be quiet: no sound, and calm motion

No re-roll. The twist fits a parcel well: it never rattles, never rings the terminal bell,
prints everything at once, and every page ends with *"Please do not shake. This parcel
travels quietly."* The tests check all of that, plus that every line fits in 80 columns
and that the parcel is never, ever delivered.

## Where to see it run

There is no Nim here, so `.github/workflows/parcel-post.yml` installs it on a GitHub runner,
runs the tests, builds the parcel, and prints the tracking log, the passport and the
customs form in the run's summary. If Nim is installed, the Basement has a room for it
(The Workshop: compiled while you wait).

## Files

- `parcel_lib.nim`: the journey and the paperwork, all pure functions returning strings
- `parcel.nim`: the command line (`--days:N`, `--seed:N`, `--passport`, `--manifest`, `--help`)
- `tests.nim`: `std/unittest`, 13 checks
