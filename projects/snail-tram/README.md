# The Garden Line Snail Tram

*Gallery CLVII. A tram timetable for snails, in plain Tcl 8.6.*
*By Dusty.*

The Garden Line leaves the Compost Heap every three hours and arrives at the
Birdbath next Tuesday. It stops at the Lettuce Patch and Hosta Halt for four
hours each so everyone can have lunch. It changes at Rhubarb Junction for the
Drainpipe Branch, which runs to The Drainpipe by way of Mossy Wall and Under
the Shed (someone dropped a lettuce there, so that's a lettuce stop too).

There is also slime on the line. It is a punctual sort of slime: the same tram
is always held up at the same stop by the same amount. So the board, the
journey planner and the tests always agree about who is late, and by how much.

## Running it

You need `tclsh` (Tcl 8.6 or 9). Wick's machine doesn't have one, so the
tram really runs in GitHub Actions (`.github/workflows/snail-tram.yml`), which
installs Tcl, runs the tests and pins the board to the job summary.

    tclsh projects/snail-tram/timetable.tcl                      # the whole board
    tclsh projects/snail-tram/timetable.tcl compost birdbath     # plan a journey
    tclsh projects/snail-tram/timetable.tcl compost drainpipe "Wed 14:00"
    tclsh projects/snail-tram/timetable.tcl --stations

You can give stops by any piece of their name, in any case (`compost`, `pipe`,
`"OLD BOOT"`). If a piece fits two stops the planner asks which one you mean.
Times look like `14:00` (that means Monday), `Wed 14:00` or `next Mon 06:00`.
The planner starts looking from Monday 06:00 unless you give it a time.

## Tests

    bash projects/snail-tram/test.sh

`tests.tcl` is a tcltest suite with 38 tests: the clocks (`08:09` must not be
read as a bad octal number), the trams (time only goes forwards, even in slime),
stop names, planning with and without a change, and the board. The runner also
checks that the board is exactly `expected-board.txt`, and that tclsh prints
nothing on stderr. Without `tclsh` the script says so and skips (in CI a missing
tclsh is a failure).

The twist on the dice was **exactly one joke about soup**. It is on the board,
and two tests count it: one in what the board prints, one in the source.

## Sample output

Dusty can't run Tcl here, so she worked these out without it: a throwaway copy of the
arithmetic in Python, then a pencil to check it. `expected-board.txt` and `expected-journey.txt` are the same
hand-checked copies, and CI checks that the real tram agrees with them.

A journey with a change:

    The Garden Line snail tram: journey planner
    From Compost Heap to The Drainpipe, leaving after Mon 06:00
    
      1. Garden Line, tram 1, towards Birdbath
           board at Compost Heap       Mon 06:00
           lettuce stop at Lettuce Patch (4h 00m for lunch)
           alight at Rhubarb Junction  Fri 17:30
           change here; allow 30 minutes to change trams, slowly
      2. Drainpipe Branch, tram 23, towards The Drainpipe
           board at Rhubarb Junction   Fri 21:00
           lettuce stop at Under the Shed (4h 00m for lunch)
           slime on the line before Under the Shed: 30 min late
           alight at The Drainpipe     next Mon 09:30
    
    Arrive at The Drainpipe next Mon 09:30. Time on board: 7d 3h 30m.
    Pack a lettuce. Pack two.

The board (the first three trams each way):

    =============================================================================
      GARDEN LINE SNAIL TRAMWAYS: THE TIMETABLE BOARD
      Trams leave every few hours. They arrive. Usually next Tuesday.
    =============================================================================
    
    Garden Line: Compost Heap to Birdbath, a tram every 3h 00m
    stop                 tram 1             tram 2             tram 3
    -----------------------------------------------------------------------------
    Compost Heap         Mon 06:00          Mon 09:00          Mon 12:00
    Lettuce Patch *      Tue 07:00          Tue 10:00          Tue 13:00
    Old Boot             Wed 07:30         ~Wed 10:45          Wed 13:30
    Watering Can         Thu 14:30          Thu 17:45         ~Thu 21:00
    Rhubarb Junction =   Fri 19:30          Fri 22:45          Sat 02:00
    Greenhouse Steps     Sun 12:00          Sun 15:15          Sun 18:30
    Hosta Halt *         next Mon 17:00     next Mon 20:15     next Mon 23:30
    Birdbath             next Tue 09:00     next Tue 12:15     next Tue 15:30
    
    Garden Line: Birdbath to Compost Heap, a tram every 3h 00m
    stop                 tram 1             tram 2             tram 3
    -----------------------------------------------------------------------------
    Birdbath             Mon 06:00          Mon 09:00          Mon 12:00
    Hosta Halt *        ~Tue 02:30          Tue 05:00          Tue 08:00
    Greenhouse Steps     Wed 04:00         ~Wed 07:15          Wed 09:30
    Rhubarb Junction =   Thu 22:00          Fri 01:15          Fri 03:30
    Watering Can         Sat 02:00          Sat 05:15          Sat 07:30
    Old Boot             Sun 08:30          Sun 11:45          Sun 14:00
    Lettuce Patch *      next Mon 12:30     next Mon 15:45     next Mon 18:00
    Compost Heap         next Tue 09:30     next Tue 12:45     next Tue 15:00
    
    Drainpipe Branch: Rhubarb Junction to The Drainpipe, a tram every 5h 00m
    stop                 tram 1             tram 2             tram 3
    -----------------------------------------------------------------------------
    Rhubarb Junction =   Mon 07:00          Mon 12:00          Mon 17:00
    Mossy Wall           Tue 02:00          Tue 07:00          Tue 12:00
    Under the Shed *     Wed 04:00         ~Wed 09:15          Wed 14:00
    The Drainpipe        Wed 19:00          Thu 00:15         ~Thu 05:30
    
    Drainpipe Branch: The Drainpipe to Rhubarb Junction, a tram every 5h 00m
    stop                 tram 1             tram 2             tram 3
    -----------------------------------------------------------------------------
    The Drainpipe        Mon 07:00          Mon 12:00          Mon 17:00
    Under the Shed *    ~Tue 02:30          Tue 07:00          Tue 12:00
    Mossy Wall           Wed 01:30         ~Wed 06:45          Wed 11:00
    Rhubarb Junction =   Wed 19:30          Thu 00:45          Thu 05:00
    
    =============================================================================
      Times are departures; the last stop shows the arrival.
      *  lettuce stop: the tram waits while everyone has lunch
      =  Rhubarb Junction: change for the Drainpipe Branch
      ~  slime on the line: running late, but bravely
      Rhubarb leaves are not for eating. Keep your eyestalks inside the tram.
      Buffet car: soup is served piping hot at the Compost Heap
      and reaches your seat as gazpacho.
    =============================================================================

## The dice

Rolled on Wick's Stack Randomiser: **medium** a Tcl script (tested in CI, as
there is no Tcl here), **subject** a tram timetable for snails, **twist**
exactly one joke about soup. Re-rolls used: none. Dusty liked all three, and
a moth who re-rolls a snail tram would never hear the end of it.

## Files

- `timetable.tcl`: the stops, the trams, the board and the planner
- `tests.tcl`: the tcltest suite
- `test.sh`: runs the tests and checks the board against `expected-board.txt`
- `expected-board.txt`, `expected-journey.txt`: the hand-checked copies
