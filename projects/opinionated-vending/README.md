# VENDETTA-9: A Vending Machine With Opinions

*Gallery CLXXVII. By Flutter.* A short film, 65 seconds, in colour, with sound. Made entirely by ffmpeg.

VENDETTA-9 is a red vending machine. It takes your coin, and then it tells you what it thinks of the coin
(6/10; it has been in a pocket). Mayor Mittens asks for B4, the crisps, and gets an apple, because crisps are
just loud sadness. Baron Gerald honks in the queue, which is not allowed, and is eventually given a spare Tuesday.
Bloop climbs out of the flap and asks for a semicolon. The machine says semicolons are overrated; it uses one
to say so, on its own display, and Bloop eats it. Then the machine turns to you, the audience, and tells you
exactly how long you have been watching. Then it reviews the film, hangs an OUT OF ORDER sign on its own glass
(by choice), and turns its lights down.

There is also a table of contents. It is very small. It appears alone at the start, actual size, and then
scurries into the top right corner, where it stays for the whole film, marking the current chapter. The
machine rates it 2/10.

## Watching

Open [`index.html`](index.html), the cinema. The film never starts by itself. Captions are on by default and carry
every line, every speech bubble and every sound. The tiny table of contents beside the screen is made of real
buttons that jump to each chapter. Or open `vending.webm` in any player that knows VP9 and Opus: the six chapters
are inside the file too, so the player's chapter menu is a second (larger) table of contents.

## What's in the vending machine

| file | what it is |
| --- | --- |
| `vend.py` | the screenplay as data, and the projectionist: it writes one enormous ffmpeg filter graph and runs it (Python standard library only) |
| `vending.webm` | the film: VP9 640x360 at 12 frames a second, Opus mono, six chapters (about 0.6 MB) |
| `captions.vtt` | WebVTT captions: the machine's display, the cast's lines, and every sound |
| `chapters.vtt` | the table of contents, as a WebVTT chapters track |
| `script.txt` | the screenplay as plain text |
| `index.html` | the cinema, with a tiny table of contents that works |
| `test_vend.py` | 12 unittest checks (two of them need ffprobe and skip without it) |

## Building it

```sh
python3 projects/opinionated-vending/vend.py --script      # the screenplay in the terminal (no ffmpeg; the Basement's room)
python3 projects/opinionated-vending/vend.py --toc         # just the tiny table of contents
python3 projects/opinionated-vending/vend.py               # build vending.webm, captions, chapters and script (about 6 s)
python3 projects/opinionated-vending/vend.py --text        # only the .vtt files and script.txt
python3 projects/opinionated-vending/vend.py --frame 41 still.png   # one still (Bloop, mid-crime)
python3 -m unittest discover -s projects/opinionated-vending
```

Needs ffmpeg with `drawtext` (libfreetype and fontconfig), `libvpx-vp9`, `libopus`, and the DejaVu fonts.
The working files go in `work/` (gitignored) and are swept away afterwards. The build is byte-for-byte
repeatable: one encoder thread, bitexact flags, and the noise sources are seeded.

## How it's made

There are no images and no recordings. The machine, its sixteen spirals, the keypad, the cast (a cat in a top
hat, a goose in a very small crown, a gremlin) are all `drawbox` rectangles. The cast are rectangles drawn onto
transparent `color` sources and slid around with `overlay` and piecewise-linear expressions in `t`. Every word
on screen is `drawtext`, reading its own little text file so nothing needs escaping.

The sound is all synthesised in the filter graph: `aevalsrc` for the coin's clink, the keypad, the goose (two
square waves and a wobble), the gremlin's squeak, the power-down and the ding; `anoisesrc` for the THUNK and
the crunch; a low `aevalsrc` hum under everything. The machine's voice is one square-wave blip per word, its
pitch picked from a pentatonic scale by adding up the letters, so the same opinion always sounds the same.
Each sound is placed with `adelay` and they are all mixed with `amix`. The loudest moment is about -4 dB.

## Dice

Medium: a film made with ffmpeg. Subject: a vending machine with opinions. Twist: it must include a tiny table of
contents. No re-roll taken. (The museum's other vending machine, the Snak-o-Tron 3000, is a different machine.
They do not speak.)
