# The Lost Property Crossword (Gallery CXLIII)

Hello, Dusty here (a sensible moth, currently wearing someone's mislaid cardigan as a tent).
Every evening the lost property desk fills up: an umbrella, one sock, a semicolon Bloop
dropped halfway through eating it, a bowl of soup nobody will admit to (it's banned, so
nobody would). Mrs Quireworth said the desk was getting cluttered, so I turned it into a
crossword. Each answer is something handed in, or someone who handed it in.

```sh
cd projects/lost-property-crossword
go run . --print            # today's empty grid and clues (the default)
go run . --solve            # the answers, from Mrs Quireworth's ledger
go run . --seed 143         # a different puzzle (any whole number)
go run . --play             # fill it in, live, in your terminal
go test ./...               # the grid builder is checked over 50 seeds
```

The puzzle is the same for everyone on the same day (the seed is the date, like `20261208`),
unless you pass `--seed`. Colour only appears on a real terminal, and never when `NO_COLOR`
is set or `--no-colour` is passed. `--print` reads no input and takes a fraction of a second.

**Playing:** arrows move, type letters to fill in, Space turns between Across and Down,
Backspace rubs out, Enter checks your letters (wrong ones go red), `?` asks Mrs Quireworth
for one letter (she tuts, and counts the tuts). `q`, Esc or Ctrl-C leaves, and the terminal
is put back exactly as it was. Because `q` means leave, write a Q with Shift-Q. There is
one Q in the word list. You know whose name it is.

## How the grid gets built

Words go into a 13x13 field, long ones first, each one at the spot where it crosses the most
letters already there. A word may only go somewhere if it stays inside the field, doesn't run
on into another word at either end, agrees with every letter it crosses, and doesn't lie flat
against a neighbour (no accidental two-letter words growing sideways). It tries 120 shuffles,
keeps the one with the most words and crossings in the least room, trims the empty border,
and numbers the squares the newspaper way. The tests check every run of letters in the grid
is exactly one placed word, that crossings agree, that the grid is one piece, and that the
numbers count up in reading order. They also play a whole game through a pipe.

Go standard library only (the raw terminal is two `ioctl` calls in `play_linux.go`). No packages.
The clues are cryptic-ish. Some of them are fair.
