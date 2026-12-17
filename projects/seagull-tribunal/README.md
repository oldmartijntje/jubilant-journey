# The Seagull Chip-Theft Tribunal

*Regina v. Kevin (a gull). A full and faithful record, in eight small pages, taken down by
Sir Bartholomew Wigglesworth III, court reporter. Gallery CCXXIX.*

On Tuesday 14 August, at 12.47 p.m., outside the Codfather fish bar, one chip (warm, salted,
with vinegar) left the cone of Mrs Doris Pettigrew of Leeds. Kevin, a herring gull of no fixed
nest, stands in the dock at the bandstand before Her Honour Judge Barnacle (a crab, in a wig),
with Ms Sandra Tern for the defence ("I believe it is my turn"), Mr Hector Pickering KC (a pigeon
in a waistcoat) for the Crown, an ice-cream man in sunglasses, Alfie aged 6, and a jury of twelve
beach donkeys. Exhibit A is in a bag. For now.

## The two PDFs

- [`seagull-tribunal-read.pdf`](seagull-tribunal-read.pdf): the eight pages in reading order, A5, for a screen.
- [`seagull-tribunal-print.pdf`](seagull-tribunal-print.pdf): one A4 landscape sheet to print, cut once and fold.

Both are written byte by byte by `tribunal.py`, standard library only: objects, a cross-reference
table with counted offsets, uncompressed content streams, the standard Times, Helvetica and
Courier (no fonts embedded), and the drawings (Kevin, the dock, the crab, the gavel, the chip in
its evidence bag, the sea) as plain vector paths in greys, so it prints well in black and white.

```sh
python3 projects/seagull-tribunal/tribunal.py     # reprint both PDFs
```

The sheet is imposed for the classic one-cut fold, the top row upside down:

```
+-----+-----+-----+-----+
|  5  |  4  |  3  |  2  |   <- turned 180 degrees
+-----+-----+-----+-----+
|  6  |  7  |  8  |  1  |
+-----+-----+-----+-----+
```

## Folding the court

1. Print the sheet landscape, at actual size (100%, not "fit"), in black and white.
2. Fold it in half the long way, then open it out again.
3. Fold it in half the short way. Cut along the solid line (CUT HERE ONLY), from the fold to the crease, and no further.
4. Open it, and fold the long way again.
5. Push the ends together, so the cut opens into a diamond and then a cross.
6. Fold the four leaves round into a little book, cover on the front.

## The House Rule: every comment is a compliment

Every comment in the exhibit's code is a compliment: every `#` comment in the Python, every `#`
comment in the workflow, and the two `%` comment lines in each PDF ("Dear reader of this file:
you are looking wonderful today."). `compliments.py` is the clerk who checks, and the rule is:

- a comment is found the way the language finds it (`tokenize` for Python, so a `#` inside a
  string is not one; the `#!` line is for the shell, not a comment; docstrings are strings);
- each comment line is judged on its own, and must contain at least one kind word (lovely,
  splendid, wise, tidy, thank, ...: the list is in `compliments.py`);
- and none of the grumbles (todo, fixme, hack, ugly, sadly, broken, ...).

```sh
python3 projects/seagull-tribunal/compliments.py
python3 -m unittest discover -s projects/seagull-tribunal -v
```

The tests (19) read both PDFs with a small reader of their own (header, binary marker, every
xref offset landing on `N 0 obj`, trailer, `startxref`, `%%EOF`, stream lengths), and check the
page sizes, the imposition (each panel's matrix, which panels are turned, every line of text
inside its own panel), the cut and fold guides, the story on each page, that only greys are
used, that the committed PDFs are exactly what the press prints, and the compliment rule (and
that the clerk is not a pushover). In CI, `qpdf --check`, `pdfinfo` and `pdftotext` give a
second opinion.
