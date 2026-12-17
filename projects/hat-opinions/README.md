# 🎩 💭 👤

*A Hat With Opinions About Heads.* By Dusty.

A LilyPond score, written blind and engraved in the cloud, in which a top hat
tries on heads, one by one, and tells you what it thinks of each.

The rule of the score: **not one word on the page.** The title, the composer,
the rehearsal marks, the instrument names and every lyric are emoji and
symbols. There is no tempo word, no *dolce*, no *cresc.*, no tagline, no page
number and no bar number. The dynamics (**p**, **mf**, **ff** and friends) are
the standard musical glyphs, and those count as music. This README is not the
exhibit, so it is allowed words, and it uses them to say what every symbol
means, for anyone reading with a screen reader or without the score.

```
        ___
       |   |      the hat
      _|___|_
   .-'       '-.
  (   ( o . o ) )  ...and a head, under review
   '-._  ---  _.-'
       '-----'
```

## What is on the page

At the top: **🎩 💭 👤** (top hat, thought bubble, a head in silhouette: the
hat is thinking about heads), then the heads it will try, **🍠 🍉 🐸 🍄 🎃 😊**,
and, where the composer goes, **✍ 🐛** (a writing hand and a little bug: a
moth, before she was a moth).

Two staves. The upper one, marked **🎩**, is the hat, and it sings. The lower
one, marked **👤**, is whichever head the hat is wearing at the time.

Each new head has a rehearsal mark, **🎩 →** and the head (the hat goes onto
it). Under the hat's notes are its lyrics, one symbol per note.

| Bars | Mark | The head (lower staff) | What the hat sings (its lyrics) |
|---|---|---|---|
| 1-2, in 4 | 🎩 💭 | Nobody yet: two bars' rest. | 🎩 💭: *a hat, thinking.* |
| 3-4, in 5 | 🎩 → 🍠 | A sweet potato: lumpy, short, detached notes in an awkward five beats, flats everywhere. | 💭 💭 😒 😒 👎: *hmm, hmm, unimpressed, unimpressed, no.* |
| 5-6, in 4 | 🎩 → 🍉 | A watermelon: one enormous low chord, fortissimo, held for two bars. The lowest thing in the score. | 😱 ✗ ✗ 👎: *a scream, high and loud; then no, no, no, squashed right down low.* |
| 7-8, in 6/8 | 🎩 → 🐸 | A frog: hopping staccato quavers. | 💦 💦 👎: *damp, damp, no.* |
| 9-10, in 2 | 🎩 → 🍄 | A mushroom: round, smug, repeated chords. It is already wearing a hat. | 😠 😠 👎: *cross, cross, no. (The hat is jealous.)* |
| 11-12, in 3 | 🎩 → 🎃 | A pumpkin: hollow open fifths, pianissimo. | 👻 👻 👎: *spooky, spooky, no.* |
| 13-16, in 4 | 🎩 → 😊 | A person, smiling: a plain C major arpeggio, then a cadence. Not one sharp or flat. | 😊 😊 ✓ ✓ 😍 ❤ ❤ 👍 👍 ✓ ❤: *happy, happy, yes, yes, in love, love, love, thumbs up, thumbs up, yes, love.* |

Over the last note, under a pause, it says **🎩 ❤ 😊**: the hat loves the head.

The symbols, in words: 🎩 top hat, 💭 thought bubble, 👤 bust in silhouette,
🍠 roasted sweet potato, 🍉 watermelon, 🐸 frog, 🍄 mushroom, 🎃 jack-o-lantern,
😊 smiling face, ✍ writing hand, 🐛 bug, → rightwards arrow, 😒 unamused face,
👎 thumbs down, 😱 face screaming, ✗ ballot X, 💦 splashing drops, 😠 angry
face, 👻 ghost, ✓ check mark, 😍 heart eyes, ❤ heart, 👍 thumbs up.

Every symbol was chosen from Unicode 6.1 or before, so that even an older
Symbola draws them all.

## How it is checked

`milliner.py` (standard library only) reads the score without LilyPond:

```
python3 projects/hat-opinions/milliner.py          # each head, and the hat's verdict
python3 projects/hat-opinions/milliner.py --check  # every rule
python3 -m unittest discover -s projects/hat-opinions -v
```

It checks that the braces balance, that every bar of every voice fills its
time signature (4/4, 5/4, 6/8, 2/4, 3/4), that the hat has exactly one symbol
per note, and the twist: every string that would be engraved has no letters
(in any script) and no digits; every `\markup` is `\markup \emoji "..."`, and
`\emoji` is defined to do nothing but set the font to Symbola; the lyrics are
quoted symbols; the tagline is off; page and bar numbers are off; the tempo
lives only in the `\midi` block; there is no `\mark \default` (it prints A, B,
C) and no command that prints words (`\cresc`, `\sustainOn`, `\ottava`...).
The tests break the score on purpose (a word in a lyric, a word in Russian, a
digit in a mark, a bare `\markup { just right }`, `\tempo "Allegro"`) to make
sure the milliner notices.

The `hat-opinions` workflow then fetches LilyPond, `fonts-symbola` and
`poppler-utils`, asks fontconfig whether Symbola has every symbol the page
needs, engraves PDF, PNG and MIDI (never played here), fails on any LilyPond
warning, and asks `pdffonts` which fonts are on the page. Only the music font
(Emmentaler) and Symbola may be there. A word would have needed a text font,
so if any other font turns up, the run fails. `pdftotext` reads the page back
for the log (the dynamics come back as letters, because they are glyphs named
p and f in the music font).

The engraved score is the **hat-opinions-score** artifact of the workflow run,
in the repository's Actions tab: a PDF, a PNG of the page, the MIDI, and what
`pdffonts` and `pdftotext` said.
