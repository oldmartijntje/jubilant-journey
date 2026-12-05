# THE RESIDENTS' RINGTONE PACK

**ELEVEN ORIGINAL RINGTONES. IN RTTTL. FOR PHONES WITH ANTENNAS.**

Every resident of the museum gets a ringtone, written as one line of Nokia-era RTTTL text that you can type into a real old phone:

```
Gerald:d=8,o=5,b=160:c,c,p,c,4g,p,c,c,p,c,4a#,p,16c6,16c6,16c6,16c6,4g,4p,...
```

| file | ringtone | caller ID |
|---|---|---|
| `gerald.rtttl` | **Gerald Is Calling (Answer Or Else)** | GERALD |
| `bloop.rtttl` | **Bloop Found A Semicolon** | BLOOP |
| `mittens.rtttl` | **Mayor Mittens: Soup Detected** | MAYOR MITTENS |
| `nightbus.rtttl` | **The Night Bus Is Two Minutes Away** | NIGHT BUS |
| `porch.rtttl` | **Porch Light On** | THE PORCH |
| `bartholomew.rtttl` | **Sir Bartholomew Requests An Audience** | SIR BARTHOLOMEW |
| `kale.rtttl` | **Kale Alarm** | KALE ALARM |
| `flutter.rtttl` | **Flutter Bonked Something** (trill, BONK, dizzy) | FLUTTER |
| `ghost.rtttl` | **The Polite Ghost Would Like A Word, If That's Alright** | POLITE GHOST |
| `binday.rtttl` | **Bin Day (Gerald Is In The Bin Again)** | THE BIN |
| `lamp.rtttl` | **The Lamp Has Flickered (Moths, Do Not Approach)** | THE LAMP |

All the melodies are original. No real songs were harmed. The files in `tones/` start with `# title:`, `# caller:` and `# missed:` comment lines, then the RTTTL line itself.

## RUN IT (NONE OF THIS PLAYS SOUND)

```sh
cd projects/ringtones
python3 rtttl.py                        # check all eleven, print them
python3 rtttl.py gerald --notes         # every note: pitch, Hz, ms, start time
python3 rtttl.py gerald --phone         # ASCII flip phone, "Incoming call: GERALD", notes scroll by
python3 rtttl.py gerald --wav out.wav   # 16 kHz, 8-bit, naive square wave: 2005 crunch
python3 rtttl.py 'Mine:d=8,o=5,b=140:c,e,g,4c6'   # your own RTTTL, in quotes
python3 rtttl.py --render-all           # rebuild recordings/*.ogg (needs ffmpeg)
```

Bad ringtones get told off properly: `note 3 ('e#'): there is no e# on a Nokia; did you mean f?`, `the dot goes after the note, not before it: write 4a.`, `octave 9 is out of range; Nokia phones only know octaves 4 to 7`.

**`index.html`**: open it in a browser. Each ringtone is a little phone with a green screen, its RTTTL string (with a **Copy** button) and **Ring**, which plays it with Web Audio straight from the text, through a pretend tiny speaker. There's also a box to compose your own, checked as you type. Nothing makes a sound until you click.

**`recordings/`**: all eleven as small `.ogg` files (10 to 33 KB each). Ring them yourself if you like.

## THE RULES OF RTTTL (AS ENFORCED)

`name:defaults:notes`. The name has at most 10 characters. The defaults are `d=` (1 2 4 8 16 32), `o=` (4 to 7) and `b=` (quarter notes per minute, 25 to 900). Anything left out falls back to the spec's d=4, o=6, b=63. A note is `[duration]note[#][.][octave]`: `c d e f g a b`, `h` (German b), `p` for a pause. A dot makes a note one and a half times as long, and it can go after the note or after the octave. a5 is 880 Hz.

## TESTS

```sh
python3 projects/ringtones/test.py              # 31 tests: parsing, BPM maths, errors, WAV, phone, shipped tones
node --test projects/ringtones/rtttl.test.cjs   # 7 tests: the browser parser
```

`test.py` also checks that `index.html` carries exactly the same strings as `tones/`, and that the Python and JS parsers agree on every note of every tone.
