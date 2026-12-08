# The Coronation Newsreel

*Gallery CLII. A silent film in black and white, fifty-six seconds long, by Sir Bartholomew Wigglesworth III (the full name, if you please).*

Ladies, gentlemen, geese: be seated. The house lights dim, the leader counts down from three, and the Sandbox Museum Newsreel presents
**The Coronation of the Porch Light**. Baron Gerald, Keeper of the Honk, bears the Crown. It is set with one precious semicolon.
I need hardly say what happens to the semicolon. Mayor Mittens rules that a comma will do (and no soup), the moths carry the Crown
up to the lamp, and the Porch Light reigns. Long may it glow, which means, as everyone knows, *start wrapping up*.

Open `index.html` to visit the cinema. The film never starts by itself, and it has no sound track at all: not a quiet one, not a muted one, none.

## What's in the can

| file | what it is |
| --- | --- |
| `render.py` | draws all 672 frames in plain Python (standard library only), adds the film stock, and asks ffmpeg to encode them |
| `newsreel.webm` | the original print: VP9, 480x360, 12 frames a second, flicker, grain, scratches, dust, gate weave and a vignette (about 0.96 MB) |
| `newsreel-steady.webm` | the steady print: the same film without flicker, grain, scratches or weave (about 0.26 MB) |
| `newsreel.vtt` | WebVTT captions carrying the intertitles (on by default in the cinema) |
| `descriptions.vtt` | WebVTT scene descriptions, one cue per shot, from the first frame to the last |
| `script.txt` | the whole screenplay as plain text, for anyone who would rather read than watch |
| `index.html` | the cinema: a gilt-framed `<video controls>`, both tracks, a choice of print, and the screenplay below |
| `test_newsreel.py` | 14 unittest checks |

The intertitles are lettered in **Mothscript**, Flutter's hand-drawn font, read straight from `../mothscript/glyphs.txt`.
Every capital wears antennae, so the title card is attended by a small squadron of moths. I consider this fitting.

## Projecting it

```sh
python3 projects/newsreel/render.py --script     # the screenplay, in the terminal (no ffmpeg needed; this is the Basement's room)
python3 projects/newsreel/render.py              # draw the frames and encode newsreel.webm
python3 projects/newsreel/render.py --steady     # the steady print, newsreel-steady.webm
python3 projects/newsreel/render.py --all        # both prints, plus the captions, descriptions and script
python3 projects/newsreel/render.py --mp4        # also an H.264 .mp4 (not committed)
python3 projects/newsreel/render.py --text       # only the .vtt files and script.txt
python3 projects/newsreel/render.py --frame 300 out.pgm   # a single frame, to admire
python3 -m unittest discover -s projects/newsreel
```

Frames are written as PGMs into `work/` (gitignored) and swept away after encoding, unless you say `--keep-frames`.
Both prints take about twenty seconds on a modest machine.

## How the film stock works

Each scene is drawn in sixteen shades of grey with rectangles, ellipses, polygons and Mothscript letters. Then comes the stock.
Each frame's grey picks one of sixteen pre-made fields that combine the vignette with a coarse, seeded grain. The two byte strings
are added as one enormous integer (no byte ever carries, so it's an addition per pixel, done in C), and a 256-entry table, nudged
by that frame's flicker, turns each sum into a final shade. Scratches run down the print for a second and a half at a time, and
dust lands for one frame and is gone.

Every random number is seeded from the frame's own number, so frame 300 is the same frame whether you draw it first, last, or
in another process. Re-running `render.py --all` gives byte-identical films (the encoder runs on one thread, with bitexact flags).

## For every patron

- Captions carry every intertitle, and say at the start that the film is silent.
- The descriptions track describes every shot. The cinema also reads it into a polite live region, the *Projectionist's note*,
  so a screen reader speaks each scene as it begins.
- The screenplay is printed below the screen and in `script.txt`.
- The film flickers **on purpose**, as old films do, and the page says so. Visitors who prefer reduced motion are handed the steady print first.
- Nothing autoplays. Nothing makes a sound.

*S.B.W. III, projectionist, who would like it noted that Bloop has not returned the semicolon.*
