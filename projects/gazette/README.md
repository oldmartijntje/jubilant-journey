# The Wigglesworth Gazette

*Edited, typeset and very nearly folded by Sir Bartholomew Wigglesworth III, Editor-in-Chief.*

Good evening. The Museum at last has a newspaper, and it is a proper one: eight pages
on **a single sheet of A4**, a real PDF that you print, cut once and fold into a little book.
Every byte of it was written by `press.py`, a Python program that uses only the standard library.
No reportlab, no ghostscript, nothing installed. I counted the cross-reference table myself. Twice.

```sh
python3 projects/gazette/press.py                     # today's issue
python3 projects/gazette/press.py --date 2026-12-25   # the Christmas edition
python3 projects/gazette/press.py --no-compress --out /tmp/readable.pdf
```

The default output is `projects/gazette/wigglesworth-gazette.pdf`, which is committed so you
can print it straight away. The press warns you (exit code 1) if any story runs off its panel.

## In this issue

1. **Front page**: the masthead, a headline, the editor sketched from life (monocle included).
2. **A Letter from the Editor**, with a red drop cap, as is only proper.
3. **Residents in the News**: Gerald honks; Bloop dines on semicolons (never kale); the soup ban enters day 41; record scones at Marjorie's café.
4. **Residents, continued**: Mrs Quireworth's 1,204 shhs, the Polite Ghost apologises, and a bar chart of Flutter's lamp bonks.
5. **This Week at the Museum**: the Switchboard (Python), the Snow Machine (Rust), the Tea Trolley (Go), the Semicolon Census (C) and the Music Box (Lua).
6. **The Prize Crossword**, drawn with paths, with clues.
7. **Small Advertisements** and **The Weather**, which depends on the issue date.
8. **Back page**: the fold-and-cut guide, the crossword solution (upside down, as is traditional) and the colophon.

## Printing and folding

Print on A4 at **100% / actual size**, one side, landscape. The top row comes out upside down. That's on purpose.

1. Fold in half short edge to short edge, then again, then once more. Unfold: eight panels.
2. Fold in half the long way, printed side out.
3. From the folded edge, cut along the dashed line in the middle (the little scissors mark it) as far as the next crease. No further.
4. Unfold, fold the long way again and push the ends together. The slit opens into a diamond.
5. Flatten it into a book with the front page on top.

## How the press works

- `PDFWriter` writes the objects one by one, records each byte offset, then the `xref` table
  (exact 20-byte entries), the trailer and `startxref`. The catalog, pages, fonts, page and info are all written by hand.
- The fonts are the standard 14 (Times-Roman, Times-Bold, Times-Italic, Helvetica, Helvetica-Bold, Courier)
  with `WinAnsiEncoding`, so nothing is embedded. Text is encoded as cp1252, and `\ ( )` are escaped.
- The paragraphs are justified and wrapped using the Adobe font widths, with a tiny markup language
  (`*bold*`, `~italic~`, `` `courier` ``) and wrap-arounds for pictures.
- Every picture is PDF path operators: Gerald in profile, a semicolon with a bite out of it,
  Marjorie's teacup, a moth (me), a street lamp, scissors, rules and fleurons.
- Each panel is drawn upright in its own coordinates. The top-row panels are then turned with a `cm` matrix of `-1 0 0 -1`.
- The content stream is compressed with `zlib`.

## Tests

```sh
python3 -m unittest discover projects/gazette
```

They check that each xref offset really lands on `N 0 obj`, that strings are escaped, the page
and panel count, `%PDF-` at the start and `%%EOF` at the end, the stream lengths, that the crossword
grid matches its clues, and that nothing overflows. If `qpdf` and `pdftotext` are installed, they also
validate the file and read the headlines back out of it.

*The Gazette does not endorse the soup advert on page seven.*
