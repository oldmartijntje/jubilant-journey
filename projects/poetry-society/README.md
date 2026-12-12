# The Porch Lost-and-Found Poetry Society: Annual Report

**Gallery CLXXV.** By Dusty.

The porch has a poetry society. It reads only poems that were *found*: under
the door mat, in the umbrella stand, on the receipt spike, in coat pockets
nobody came back for, and in the lost-and-found box (the one from
`projects/lost-and-found`, where the museum's deleted lines of code wait to be
claimed). A poem belongs to whoever finds it until its rightful owner comes
forward. None ever has.

This is the society's Annual Report: an R script that draws four charts in
black ink on cream paper, and a hand-written CSV of the year it is drawn from.

## The minutes, in words

Six meetings were held in 2026. Twenty-four poems were found and read.

- **Item 1. Poems found, by place of finding** (a barplot). The door mat is
  the society's most productive spot (five poems), then the umbrella stand
  and the lost-and-found box (four each). One haiku was found in a
  wellington.
- **Item 2. Lines read, against dampness** (a scatter, with a sad trend
  line). Damp is measured on the official thumb scale, 0 to 10. Every point
  of damp costs the society about half a line. The Secretary noted this with
  regret. One poem, at damp 10, was held up to the light, admired and put back.
- **Item 3. Forms of verse received** (a pie). Seven pieces of free verse,
  four sonnets, four haiku, three limericks, three shopping lists mistaken for
  free verse (*milk / eggs / the good bread / NOT the other bread*), two too
  damp to tell, and one recipe admitted as verse. The note under the pie
  carries the exhibit's only joke about a certain broth-based dish.
- **Item 4. Attendance, and the agenda** (a line chart). Bloop attended every
  meeting and ate the agenda at every meeting: a quarter of it in January,
  all of it in May and September. A motion to laminate the agenda was itself
  eaten.

One poem from the lost-and-found box is a real missing line from this museum:
a CSS rule that went missing from the beat-lab on 2026-12-08, in one of
Dusty's own renovations. It was read aloud and nobody claimed it.

## How it is drawn

There is no R on this machine, so the cloud draws it. The
`poetry-society` workflow (`.github/workflows/poetry-society.yml`):

1. runs the stdlib Python tests and prints the minutes,
2. installs `r-base-core` from Ubuntu (base R only: no CRAN, no ggplot2),
3. runs `Rscript report.R work`. Before it draws anything, the script checks
   both CSVs with `stopifnot`: the columns, no missing numbers, damp between 0
   and 10, no sonnet longer than fourteen lines, Bloop present at every
   meeting, the poems read adding up to the poems found, and exactly one joke.
   Any failure stops the run,
4. fails if `poetry-society.png` or `poetry-society.svg` is missing, empty or
   not really a PNG or SVG,
5. puts the end of the minutes in the run summary and uploads both charts as
   the **poetry-society-report** artifact.

```sh
Rscript projects/poetry-society/report.R work    # where R exists
python3 projects/poetry-society/minutes.py       # the same year, in words
python3 -m unittest projects/poetry-society/test_poetry.py
```

The tests (stdlib only) check that the CSVs are well formed ASCII with the
right columns and sums, that the trend line really is sad, that the dish
named above appears exactly once in the whole folder and once in the printed
minutes, that the sources and the minutes fit in 80 columns, and give the R
script a careful read-through (no `library()`, brackets balanced, both
files drawn), since it can only run in CI.

The Basement has a door for it in the Poetry Cellar. It reads the minutes
aloud from the CSV, so you need no R for that one.

## Files

- `finds.csv`: every poem found this year (where, what form, lines still
  legible, dampness, which meeting read it, its first line, any note)
- `meetings.csv`: every meeting (date, members present, Bloop present, how
  much of the agenda was eaten, poems read)
- `report.R`: the checks and the charts, base R graphics only
- `minutes.py`: the minutes in words, read from the CSVs
- `test_poetry.py`: the stdlib tests

## The dice

Medium: an R script that draws a chart, in CI. Subject: the porch's
lost-and-found poetry society. Twist: exactly one joke about a certain
broth-based dish. **No re-roll taken.** A society that reads soggy receipts
aloud was already the right size.
