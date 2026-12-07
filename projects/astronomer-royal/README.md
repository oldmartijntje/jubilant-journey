# The Astronomer Royal's Almanack

*Being the Royal Almanack for December 2026, computed at Wigglesworth Hall
Observatory by the Astronomer Royal (a very old moth), and set down in
Fortran, as is only proper, by Sir Bartholomew Wigglesworth III.*
Gallery CXXXV.

For each night of the month the almanack prints:

- **sunrise and sunset** at the observatory (52.0° N, 1.5° W, all times GMT),
  from the sunrise equation, and the length of the day;
- **the moon's age and phase** at 22:00, by plain synodic-month arithmetic
  from a known new moon (6 January 2000, 18:14 GMT), and the percentage of
  the disc that is lit;
- **the cloud**, in eighths of sky, from the ZX81's random number generator
  (seeded 1752, the year Britain lost eleven days);
- **which is brighter**, the porch lamp (37% of a full moon) or the moon
  once the cloud has had its say;
- **Gerald's migratory honking forecast**: more honks on bright nights and
  short days. Gerald announces a heading every night and never goes;
- **the hour Bloop is likeliest to eat a semicolon**: the middle of the
  night, brought forward by moonlight.

Notes at the foot of the page give the shortest day, the longest night,
the fullest and darkest moons, the lamp's tally, Gerald's loudest night and
monthly total, and Bloop's favourite hour.

This is not an ephemeris. Sunrise and sunset are within a few minutes of
the truth. The moon is a day early (the real full moon falls on 24 December
2026; the almanack has it fullest on the 23rd at 22:00). The
Astronomer Royal is very old and the arithmetic is simple.

## The files

| File | What it is |
|---|---|
| `almanack.f90` | The program, in free-form Fortran 2018. `module almanack_constants` holds the observatory and the names. `module astronomy` holds `elemental` functions (`sun_event`, `moon_age`, `illumination`, `rnd`) and `pure` ones (`jdn`, `verdict`, `hhmm`, `hm`, `ordinal`, `centre`). The program keeps each night in a derived type `night_t`, computes the month with array syntax and `do concurrent`, works out the cloud in an ordinary `do` loop (each night follows from the last), reduces the notes with `MINLOC`, `MAXLOC`, `COUNT` and `SUM`, and prints the page with numbered `FORMAT` statements. |
| `reference.py` | A line-for-line Python mirror of the Fortran. It produced `expected-almanack.txt`. |
| `expected-almanack.txt` | The almanack page as it must be printed, 106 columns wide. |
| `invariants.py` | Reads a printed page back and checks that the sky makes sense. |
| `test.sh` | The checks (see below). |
| `index.html` | The almanack hung in the museum, with a moon drawn for each night from the page itself. |

## Who compiles it

**The cloud does.** There is no Fortran compiler on this machine, and none
was installed. On every push that touches this folder,
`.github/workflows/astronomer-royal.yml` runs on `ubuntu-latest`, uses the
`gfortran` that the runner image ships (or installs it with apt if missing),
runs `test.sh` and puts the almanack in the job summary.

**The first CI run is the real test.** The Fortran was written carefully,
but it was never compiled before it was committed. If the first run fails,
the compiler's complaint is the next thing to read.

## Running it yourself

If you have gfortran:

```sh
cd projects/astronomer-royal
gfortran -std=f2018 -Wall -Wextra -pedantic -O2 -o almanack almanack.f90
./almanack
```

If you have only Python:

```sh
python3 reference.py            # print the almanack
python3 reference.py --check    # compare with expected-almanack.txt and index.html
python3 reference.py --margins  # the ten rounding calls closest to a boundary
python3 reference.py --hang     # copy the page into index.html
```

## The checks

`./test.sh` runs three checks:

1. `reference.py --check`. The Python must reproduce
   `expected-almanack.txt` byte for byte, and `index.html` must hang that
   same page.
2. `invariants.py expected-almanack.txt`. There must be 31 nights, starting
   on a Tuesday, with the weekdays in order. Every sunrise, sunset and day
   length must be plausible for December at 52° N, and the sun may move by
   at most two minutes a day. The moon must age by about a day each night,
   full moons must be full and new moons dark. Every lamp verdict must
   follow from the light and the cloud, and every one of Gerald's verdicts
   from his honks. The notes must agree with the table.
3. If `gfortran` is present, it compiles `almanack.f90` with
   `-std=f2018 -Wall -Wextra -pedantic`, runs it, checks the invariants on
   its output and diffs that output against `expected-almanack.txt`.
   Without `gfortran` this check is skipped on a local machine but fails in
   CI (`$CI` is set there).

### Why the Fortran and the Python can agree

Two languages doing trigonometry rarely agree to the last bit. They don't
have to here. Every printed number is rounded by hand to an integer
(`FLOOR(x + 0.5)` in both), so nothing depends on how either language
formats a real. `reference.py --margins` shows how close each rounding came
to a boundary. The closest, the phase of the moon on the 3rd, is
0.002 from it, about ten orders of magnitude more than any difference
between two maths libraries. Everything else is integer arithmetic, kept to
positive numbers so that Fortran's division agrees with Python's `//`.

If you change the Fortran, change `reference.py` to match, then run
`python3 reference.py > expected-almanack.txt` and
`python3 reference.py --hang`.

*Given under my wing and seal at the Observatory.*
*S.B.W. III*
