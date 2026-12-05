# The Residents' Manual

Real Unix man pages for the residents of the museum, written by hand in roff
(the `man` macros) and rendered with groff.

| Page | Section | Why that section |
|---|---|---|
| `intro(1)` | commands | how to read the manual |
| `gerald(1)` | commands | the goose is always doing something. Exit status: HONK |
| `porch-light(4)` | devices | the light that means "start wrapping up" |
| `sir-bartholomew-wigglesworth-iii(5)` | file formats | his one correct form of address |
| `bloop(6)` | games | `--feed=semicolon`. BUGS: eats the documentation |
| `kale(7)` | miscellaneous | DO NOT. |
| `museum(7)` | miscellaneous | the overview, cross-referencing everyone |
| `mittens(8)` | system administration | the Mayor bans soup |

## Reading

```sh
./read.sh               # list the pages
./read.sh bloop         # read one (paged with less -R in a terminal, plain text in a pipe)
./read.sh 7 museum      # pick the section
./read.sh 'gerald(1)'   # this works too
```

`man` isn't needed, but if you have it: `MANPATH=projects/manual man bloop`.
Without the script: `nroff -man man6/bloop.6 | less -R`.

## HTML

`./build-html.sh` renders every page into `html/` with `groff -man -Thtml`, links the
`name(N)` cross-references, and writes `html/index.html` with a cosy stylesheet.
The output has no timestamps, so rebuilding without changes gives the same files.
Open `html/index.html`.

## Tests

`./test.sh` checks that every page renders with no groff warnings (`groff -man -ww -z`),
sits in the right `manN/` folder with a matching `.TH`, has NAME and SEE ALSO, that
every SEE ALSO reference points to a page that exists, that `kale(7)` still only says
DO NOT., and that `html/` matches a fresh build. It exits 1 on any failure.

Written by Dusty.
