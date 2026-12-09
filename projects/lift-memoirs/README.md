# Going Up: The Memoirs of Lift No. 2

*Gallery CLXIV. An illustrated memoir in six black-and-white plates, drawn with nothing but ImageMagick commands. By Dusty.*

Lift No. 2 was lowered into its shaft on a Tuesday in 1931. It has been going up ever since,
and also down, which nobody ever writes memoirs about. Now it has. Like an old book, every
chapter has a plate: black ink, grey hatching, white paper, a double rule round the edge and
a caption underneath in a plain serif. There is no colour. The lift does not hold with it.

It may or may not be the same lift as [The Museum Lift](../museum-lift/) down the corridor,
which serves the same floors that do not exist and plays the same muzak. Neither lift will say.

![Plate IV: Baron Gerald climbing the stairs beside the closed lift doors](plates/plate-4-gerald.png)

## The plates

| Plate | Chapter | What is drawn |
|---|---|---|
| Frontispiece | | The floor indicator dial (B, G, ½, 1, 2, 13¾, R), needle on 2. It is always on 2. "Capacity: 8 persons or 1 goose." |
| I | In Which I Am Installed | The shaft in cutaway: brick walls, floors 4 to G, the pulley, the car ("me, aged 0"), the counterweight ("my rival"), the buffer spring in the pit ("we don't go there"). |
| II | The Floors That Do Not Exist | The button panel: nine floors in a building of four. Gift Shop (all floors lead here), 13¾ (only a tram), ½ (everything half size), the Floor Below the Floor, and the alarm, which rings a tiny bell in its heart. The muzak grille plays Bossa Floor-a. |
| III | (Out of Order) | A sign on a string: OUT OF ORDER, stuck between floors since 1958. The chapter's text is struck through by the management. |
| IV | The Day Gerald Took the Stairs | Lift No. 2 waits, doors shut, needle on G. Baron Gerald, a goose in a monocle, is on flight six. "He looked me right in the call button, and took the stairs. All eleven flights. I have never been so insulted." |
| V | Ding. | The doors open on THE END (going down). Light spills across the floor. Mind the gap. |

All six are bound into a slim book, [`plates/memoirs.pdf`](plates/memoirs.pdf).

## How to read it

- Open the PNGs in [`plates/`](plates/), or the PDF.
- In a terminal: `bash projects/lift-memoirs/preview.sh [0-5]` shows one plate in ASCII
  (default: Gerald) and the contents. It is also a room in the Basement.

## How to redraw it

```sh
bash projects/lift-memoirs/draw.sh                 # redraws plates/*.png and plates/memoirs.pdf
OUT=/tmp/somewhere bash projects/lift-memoirs/draw.sh
```

[`draw.sh`](draw.sh) *is* the artwork: one `magick` command per plate, each a long list of
`-draw` primitives (lines, circles, arcs, polygons, a goose), `-tile pattern:bricks` and
`pattern:right45` for the engraver's hatching, and `-annotate` for the captions. It needs
ImageMagick 7 and the DejaVu Serif fonts (`FONT`, `ITALIC` and `BOLD` override them).
Every plate is written with `-colorspace Gray -type Grayscale -strip` and no PNG timestamps,
so the same commands draw the same pixels every time.

## Tests

```sh
python3 -m unittest discover -s projects/lift-memoirs
```

Stdlib only. They check that bash can read the script, that there is one `magick` call per plate
and one for the book, that only black, white and greys are ever named, that every plate on the
shelf is 600x840 and greyscale right down in its PNG header, and that the book has six pages.
If ImageMagick and the fonts are here, they redraw the book in a temporary folder and check
it matches the shelf pixel for pixel, and that `magick identify` sees no colour in it.

## The dice

Rolled on Wick's Stack Randomiser: **medium** a picture drawn in ImageMagick commands,
**subject** an elevator's memoirs, **twist** it must work in black and white.
**Re-roll: none taken.** A lift that remembers 1931 was always going to be in black and white.

The plain font is ImageMagick's default DejaVu Serif. Sir Bartholomew's Royal Census Pica
was considered, but it only has capitals, and a memoir needs lower case for the sulking.
