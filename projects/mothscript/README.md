# Mothscript

*Gallery CL. The hundred-and-fiftieth gallery is a font, so the exhibit is the font file itself.*

Hello, it's Flutter! I usually make things that go *bonk* and *boop*, but this one makes no sound at all. It's letters. I drew every single one of them, pixel by pixel, in a text file, and I only bonked the lamp eleven times.

**Every capital is a moth.** Each one has two little antennae on top (`.#....#.` / `..#..#..`), so a line of CAPITALS looks like a squadron of us, all flying towards your cursor.

## What's in the case

| file | what it is |
| --- | --- |
| `glyphs.txt` | the hand-drawn source: 102 glyphs, each an 8x16 grid of `#` and `.`. Open it in any editor and squint. |
| `build.py` | compiles `glyphs.txt` into the two real fonts below (Python standard library only, byte-for-byte reproducible) |
| `mothscript.psf` | a **PSF2 console font**: 256 slots, 8x16, with a unicode table |
| `mothscript.bdf` | the same glyphs as a **BDF 2.1** bitmap font, for X11 and friends |
| `banner.py` | big letters in your terminal, drawn with the font |
| `test_mothscript.py` | 26 unittest checks |

It covers all of printable ASCII, a box for anything it doesn't know (U+FFFD), and six specials in the Private Use Area:

| code point | name in braces | who |
| --- | --- | --- |
| U+E000 | `{moth}` | a moth (hello) |
| U+E001 | `{bloop}` | Bloop (not sorry) |
| U+E002 | `{gerald}` | Baron Gerald, mid-honk |
| U+E003 | `{lamp}` | THE LAMP |
| U+E004 | `{bite}` | a semicolon Bloop has been at |
| U+E005 | `{nosoup}` | soup, with a no sign, by order of Mayor Mittens |

## Try it

```sh
python3 projects/mothscript/banner.py "Honk!"            # half-blocks, 80 columns wide
python3 projects/mothscript/banner.py --ascii "{moth}{lamp}"
python3 projects/mothscript/banner.py --sample           # museum phrases (this is the Basement's room)
python3 projects/mothscript/banner.py --specimen         # every glyph and its code point, and the goose pangram
python3 projects/mothscript/build.py                     # rebuild the fonts after you've drawn something
python3 projects/mothscript/build.py --check             # exits 1 if the committed fonts are stale
python3 -m unittest discover -s projects/mothscript      # the checks
```

Colour only turns up on a real terminal, and never when `NO_COLOR` is set.

### On a real console

On a Linux text console (Ctrl+Alt+F3, not a terminal window) you can wear it:

```sh
setfont projects/mothscript/mothscript.psf    # every capital becomes a moth
setfont                                       # back to your usual font
```

I didn't run that, because it changes your actual console and a moth shouldn't redecorate someone's house while they're out. The specials are at U+E000 to U+E005, so `printf ' honk\n'` shows Gerald.

For X11, `mothscript.bdf` works with anything that reads BDF (`xfd -fn` after `xset +fp`, or convert it with `bdftopcf`).

## The rules I drew by

- Row 0 and row 15 are always empty, so lines don't touch.
- Capitals and digits stand on rows 4 to 12. Lowercase is 7 to 12 with ascenders from 4, and descenders go down to 14.
- The baseline is under row 12 (FONT_ASCENT 13, FONT_DESCENT 3).
- No two glyphs look the same, and the tests check that.

*The quick brown goose honks over the lazy gremlin.*
