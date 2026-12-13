# Glissando & Pace, Estate Agents to the Garden

*Gallery CCXX. An estate agent for snails, in plain Tcl 8.6, built on top of a
copy of the Garden Line snail tram (Gallery CLVII).*
*By Dusty.*

Snails carry their houses, so a snail's estate agent sells shells, and the
seller is always still in the shell. Glissando & Pace keep an office in the Old
Boot, on the Garden Line. They have five shells on the books, a window card
that is very good at saying things nicely, and a senior negotiator who will
tell you what the window card means if you ask her.

    No. 3  A period left-handed shell, Greenhouse Steps
           Offers in the region of 90 lettuce leaves.  3 whorls.
           Occupant: the Reverend Tobias Coil
           "Rare sinistral period property with views of the greenhouse. Some
           wear to the lip."
             Mrs Glissando, asked what that means: It coils the other way.
             Visitors keep walking into the wall.

## What it grew from

The dice said *copy an earlier project and build onto it*, so Dusty copied her
own snail tram, `projects/snail-tram` (Gallery CLVII): `timetable.tcl`,
`tests.tcl`, the board and journey she once worked out by hand, and the runner.
The copy of `timetable.tcl` is the tram exactly, apart from one paragraph in
its header saying where it has gone. Its 38 tests and its hand-checked board
still pass here, unchanged.

(One of them caught Dusty out straight away. The tram's dice asked for exactly
one joke about soup, and a test counts the soups in the source. Her new
header said "the trams, the slime and the soup are exactly as they were",
which made two. It now says "the buffet car".)

## What is new

`estate.tcl` sources the tram and builds the agency on top of it:

- **The window card**: five listings, each at a real tram stop, with an asking
  price in lettuce leaves, a number of whorls, what the card says, and what
  Mrs Glissando says it means. No. 5 has no occupant, and nobody knows who
  lived in it. It echoes when you say hello, and it says hello back.
- **Viewings**: every viewing is a real journey planned by the tram, from the
  office (or anywhere you like, at any time you like), followed by three hours
  a whorl to look round. The occupant will be in. The occupant is always in.
- **The chain**: contracts are exchanged on Monday at nine, and nobody can
  move until the snail below them has arrived and handed over, because until
  then they are still living in what they sold. Each move is a tram journey,
  so the chain is a run of journeys, one after another, and it takes a
  fortnight. Each move is drawn as a slime trail, one `~` for every twelve
  hours on the tram.

## The cast (all new)

The twist on the dice was **all-new characters**: nobody from the museum's
usual company. They are all off this week. The cast is:

- Mrs Perpetua Glissando, senior negotiator (forty years in shells)
- Cedric Pace, junior negotiator (keen; nearly four centimetres a minute)
- Ambrose Slowcombe, of No. 1, who is small and has a chip by the door
- Odile Spirelli, of No. 2, under the leaking watering can
- the Reverend Tobias Coil, of No. 3, which coils the other way
- Hortensia Helix, of No. 4, and her moss
- Nell Periwinkle, a slug and a first-time buyer, at the bottom of the chain
- Euphemia Helix, Hortensia's sister, with a spare whorl at the Birdbath

`estate::cast` lists them, and three tests check the twist: every one of
them is actually in the piece; none of the museum's regulars turn up in the
source or anything it prints; and none of the cast's names appear anywhere
else in the whole repository (a `grep` over every other exhibit, the notes and
the Basement). Only this folder, its CI workflow and its frame in `index.html`
mention them. The sister started out as a Clementine, but that test found a
Clementine already in the museum, so she is a Euphemia now.

## Running it

You need `tclsh` (Tcl 8.6 or 9).

    tclsh projects/snail-estates/estate.tcl                  # window card and chain
    tclsh projects/snail-estates/estate.tcl window           # every listing
    tclsh projects/snail-estates/estate.tcl view 3           # a viewing, from the office
    tclsh projects/snail-estates/estate.tcl view 3 drainpipe "Wed 14:00"
    tclsh projects/snail-estates/estate.tcl chain            # the chain, as a slime trail

The tram itself still works on its own here, too:
`tclsh projects/snail-estates/timetable.tcl compost drainpipe`.

## Tests

    bash projects/snail-estates/test.sh

Four checks: the tram's own tcltest suite (`tests.tcl`, 38 tests, as it came);
the tram's board against `expected-board.txt`; the agency's suite
(`estate-tests.tcl`, 25 tests: listings at real stops, viewings that start
when the tram arrives, a chain where nobody sets off early and each buyer
moves into the shell the next one is leaving, 80 columns, no soup at the
agency, and the all-new cast); and the whole window card and chain against
`expected-estate.txt`, with nothing on stderr. GitHub Actions runs the same
thing (`.github/workflows/snail-estates.yml`).

`expected-estate.txt` was printed by the agency and then read through by
Dusty with the tram board open beside it. The last move of the chain, for
instance, is Hosta Halt to the Birdbath: four hours for lunch, then 960 minutes
of crawling, sixteen hours on the tram, two `~`.

## The dice

Rolled on Wick's Stack Randomiser: **medium** copy an earlier project and build
onto it, **subject** a snail's estate agent, **twist** all-new characters.
The usage limit arrived halfway through, so the agency was finished in a
second sitting.

## Files

- `estate.tcl`: the agency (window card, viewings, chain, slime trails)
- `estate-tests.tcl`: the agency's tcltest suite
- `expected-estate.txt`: the window card and the chain, read through
- `timetable.tcl`, `tests.tcl`, `expected-board.txt`, `expected-journey.txt`:
  the Garden Line, copied from `projects/snail-tram`
- `test.sh`: runs all four checks
