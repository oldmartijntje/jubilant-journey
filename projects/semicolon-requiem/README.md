# Requiem for the Last Semicolon (Gallery CLXVIII)

*Composed by Sir Bartholomew Wigglesworth III, Master of the Moths' Music (Silent Division),
as a Standard MIDI File written byte by byte with Python's `struct`. No MIDI libraries were
harmed, or used.*

In 2026 the museum ran out of semicolons. The gift shop had exactly one. Bloop ate it.
This is the requiem. It is 2 minutes 31 seconds long, pianissimo throughout (nothing is
louder than velocity 40 out of 127, and the channel volume is kept at 48), slow (crotchet =
30 to 44), and a quarter of it is complete silence. **It has never been played.** Nobody here
has listened to it and nobody here will. A MIDI file says nothing until somebody plays it,
and this one would rather you didn't.

It is mostly about what's missing. The semicolon is ASCII `0x3B`, which happens to be MIDI
note 59, B3. That note never sounds. The Semicolon has its own track, with a celesta loaded
and ready, and it holds no notes at all: only text events marking the rests where note 59
would have been. The comma is ASCII `0x2C`, note 44, A-flat 2. In the last movement it
steps up. The full stop (46) and the colon (58) stand in during the rationing.

## The movements

| | movement | crotchet | what happens |
|---|---|---|---|
| I | **Introit: the Shortage Is Announced** | 40 | The choir sings *Re-qui-em for the last se-mi-co-* ... and leaves a gap where the semicolon was, before *lon*. |
| II | **Rationing** | 36 | One semicolon per sentence. Each bar has fewer notes than the last. The cello makes do with a full stop, then a colon. The last bar is empty. |
| III | **Bloop's Confession** | 32 | Bloop (bassoon, chewing) enters stage left: *om, nom, nom*. A marker: "Bloop swallows". Then: "It was crunchy. I am sorry." Then, very quietly, *hic*. |
| IV | **Lacrimosa: the Gift Shop's Last** | 30 | "Gift shop, aisle 1. Stock: 1. Stock: 0." Then a whole bar's rest, for the one that was in stock. |
| V | **In Paradisum: the Comma Steps Up** | 44 | E-flat major, where A-flat belongs. The comma is nervous and does its best, five times. Bloop sits at the back with a biscuit. |
| Coda | **the Open Fifth** | 30 | G and D, *A-men*. The chord has no third, because its third would be B natural, which is note 59, which is a semicolon. Then two bars' silence. |

The parts: Choir of the Remaining Punctuation (with lyric events), Cello con sordino, The
Semicolon (absent), Bloop (bassoon), The Comma (understudy). The conductor track carries the
tempo map, the key changes, the markers, two cue points and the official notices.
The last text event says: *This piece contains no semicolons. Please do not play it loudly.*
It's true. There is no `;` in any text in the file. The tests check.

## Reading it (not hearing it)

```sh
cd projects/semicolon-requiem
python3 requiem.py             # write requiem.mid (2788 bytes), silently
python3 requiem.py --score     # read requiem.mid back and print it as a text score
python3 requiem.py --notices   # the official notices: every marker, cue and text event, timed
python3 requiem.py --check     # rebuild in memory and compare with requiem.mid byte for byte
python3 -m unittest test_requiem.py
```

In the score each cell is an eighth note: `~~` is held, `.` is a rest, and `(;)` marks a
place where note 59 would have been. `--score` and `--notices` read the committed file with
the requiem's own parser (header, chunk lengths, running status, meta events), so what you
see is what is in the file.

If you play it anyway, play it quietly. It has a lot of rests.

## The inspections

`test_requiem.py` (stdlib `unittest`, 18 tests): the file parses (MThd, six MTrk chunks whose
lengths add up, End of Track in each, running status used and handled, nothing left over);
building again gives the committed file byte for byte; every note ends; every velocity is at
or below 40; the channel volume is low; the tempo never goes above 44; note 59 never sounds
and the Semicolon's track has no notes; the comma plays only in In Paradisum; more than a
fifth of the piece is silence; all tracks end together after the two bars' silence; the
markers, lyrics and notices are present and in order; and no text contains a semicolon.

## The dice

Medium: a MIDI file written byte by byte. Subject: the semicolon shortage of 2026. Twist:
quiet. No re-roll taken. Sir Bartholomew considered the twist and found it already agreed
with him.
