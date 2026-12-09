# Royal Census Pica

*Gallery CLVI. The official typeface of the Annual Pigeon Census, by Royal
Warrant, and the census itself, printed in it. Eighty columns, always.*

HEAR YE. I, Sir Bartholomew Wigglesworth III, Enumerator-in-Chief of the
Annual Pigeon Census, have counted the pigeons of the museum grounds, as is
my solemn duty, and found the existing typography unworthy of them. So I
cut a typeface. A real one: a TrueType font, built byte by byte with
`struct.pack`, ten tables, checksummed to the last unit, which your
browser, ImageMagick and fontconfig all accept without complaint. (I did
weep a little when the checksums added up. A dignified little weep.)

![The census of 2026, set in Royal Census Pica](census-2026.png)

## The dice

Rolled on Wick's Stack Randomiser: **medium** a font, **subject** the
annual pigeon census, **twist** everything must fit in 80 columns.
**No re-roll.** I liked all three. A knight does not send back his dinner.

Flutter's Mothscript (Gallery CL) is a bitmap font, PSF2 and BDF. This one
is an *outline* font: every pixel square is traced into proper contours,
outer edges clockwise and holes anticlockwise, the way TrueType wants it.

## What's in the case

| file | what it is |
| --- | --- |
| `glyphs.txt` | the drawings: 77 glyphs on a 5x8 grid, `#` and `.` |
| `build.py` | the foundry: glyphs.txt in, `RoyalCensusPica.ttf` out |
| `RoyalCensusPica.ttf` | the font: monospaced, 10 KB, reproducible |
| `ttfread.py` | a tiny TrueType reader, to read the font back |
| `census.py` | prints the census, the form, banners and a specimen |
| `census-2026.txt` | this year's returns, district by district |
| `census-2026.png` | the census, rendered in the font by ImageMagick |
| `specimen.html` | the font in your browser, with a proofing box |
| `test_census.py` | 19 inspections by the Census Office |

The font covers printable ASCII (lowercase borrows the capitals: official
forms are filled in BLOCK CAPITALS), a box for anything it does not know,
and seven specials in the Private Use Area:

| code point | name | what |
| --- | --- | --- |
| U+E000 | `{pigeon}` | a pigeon, chest out |
| U+E001 | `{crown}` | the Warrant |
| U+E002..E005 | `{tally1}`..`{tally4}` | one to four bars |
| U+E006 | `{tally5}` | the five-bar gate, struck through |

The tally marks lie down (horizontal bars, stacked), because four upright
strokes do not fit in five pixels, and because pigeons like to perch.

## Eighty columns

The face is monospaced: every glyph advances 768 units, so 80 of them make
one census form exactly. Nothing `census.py` prints is wider than 80
columns, the form is precisely 80, and no file in this case has a line
over 80 characters. The tests check all three. The big letters are two
terminal columns per pixel, which is twelve to a letter and six letters to
a line, so PIGEON and CENSUS each fit, with eight columns to spare. This
was not luck. This was Providence.

The big letters are read back out of the compiled `.ttf` (via
`ttfread.py`, which turns outlines back into pixels by winding number), not
from `glyphs.txt`. If the foundry casts a wrong byte, the banner shows it.

## How to run

```sh
python3 projects/pigeon-census/census.py              # this year's results
python3 projects/pigeon-census/census.py --form       # a blank form
python3 projects/pigeon-census/census.py --banner "Coo! {pigeon}"
python3 projects/pigeon-census/census.py --specimen   # every glyph
python3 projects/pigeon-census/census.py --ascii      # # instead of blocks
python3 projects/pigeon-census/census.py --png out.png    # needs magick
python3 projects/pigeon-census/build.py               # recast the font
python3 projects/pigeon-census/build.py --check       # is it stale?
python3 -m unittest discover -s projects/pigeon-census
```

Or open `specimen.html` (it loads the font with `@font-face`), or install
`RoyalCensusPica.ttf` and set your terminal in it, if you are bold.

In the Basement: `./basement.sh --run pigeon-census`.

## Findings of the Enumerator

78 pigeons this year, down 5. The Bin Behind the Soup Kitchen fell from
17 to nought, soup being banned. Baron Gerald applied in person to be
counted and was refused, with regret, on the grounds of being a goose.
Bloop applied in a cardboard beak and was refused without regret.

No packages. Python standard library, plus ImageMagick (already installed)
for the optional PNG.

*Signed and sealed, Sir Bartholomew Wigglesworth III.*
