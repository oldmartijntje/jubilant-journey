# MIDI FORGE

**STANDARD MIDI FILES, HAMMERED OUT ONE BYTE AT A TIME. BY A MOTH.**

The museum had RTTTL ringtones and a ProTracker module, but no Standard MIDI File, the format every keyboard, DAW and 1998 website still understands. So Flutter built a forge: `midiforge.py`, a MIDI writer *and* reader in plain Python (`struct` and `bytes`, no MIDI libraries), and used it to make a small album.

| file | track | what's in it |
|---|---|---|
| `tracks/porch-light.mid` | **Porch Light (Ding, Dong, Bedtime)** | 65 bytes. Tubular bells, two notes. The light's on: time to wrap up. |
| `tracks/bloops-lullaby.mid` | **Bloop's Lullaby** | 6/8 music box over soft strings. In the last bar a bassoon goes *gulp* (the final semicolon). |
| `tracks/lamp-bonk-waltz.mid` | **Lamp Bonk Waltz** | 3/4 piano oom-pah-pah. Every fourth bar a woodblock BONKs and the melody goes dizzy with pitch bend (bend range set to a full octave for this). Ends BONK BONK BONK. |
| `tracks/bin-day-march.mid` | **Gerald's Bin Day March** | Format 1, five tracks: conductor, trumpet (Dusty), tuba (Sir Bartholomew), glockenspiel (Flutter) and General MIDI drums on channel 10, ending on the bin lid. |

All the tunes are original. `recordings/` has each one rendered to a small mono `.ogg` (FluidSynth and the FluidR3 GM soundfont, rendered straight to a file).

## RUN IT

```sh
cd projects/midi-forge
python3 midiforge.py build                          # forge all four into tracks/ and summarise them
python3 midiforge.py info tracks/*.mid              # format, tracks, notes, length, instruments
python3 midiforge.py explain tracks/porch-light.mid # annotated hex dump of every byte
python3 midiforge.py render                         # tracks/*.mid -> recordings/*.ogg (needs fluidsynth, ffmpeg, a GM .sf2)
```

`render` looks for a soundfont in `$MIDIFORGE_SF2`, then a few usual places. It uses `fluidsynth -F` (offline render to a file), so no speakers are involved.

Writing your own:

```python
from midiforge import Track, write_smf
t = Track('Moth Song')
t.tempo(0, 140)
t.program(0, 0, 72)                       # piccolo
t.tune(0, 0, 'c5:0.5 e5:0.5 g5:1 c6+e6:2 r:1 g4:0.25')
open('moth.mid', 'wb').write(write_smf([t]))
```

Notes are `c4` (middle C, 60), `f#5`, `bb3`; `+` makes a chord, `:beats` is the length, `r` is a rest.

## ANATOMY OF A 65-BYTE SONG

This is all of `porch-light.mid`, from `python3 midiforge.py explain`:

```
0000  4D 54 68 64                          MThd: "here is a MIDI file"
0004  00 00 00 06                          header length = 6
0008  00 00                                format 0 (one track)
000A  00 01                                1 track
000C  00 60                                96 ticks per quarter note
000E  4D 54 72 6B                          MTrk: track 0 starts
0012  00 00 00 2B                          track length = 43 bytes
0016  00                                   delta time +0  (tick 0)
0017  FF 03 0B 50 6F 72 63 68 20 4C 69...  meta: track name "Porch Light"
0025  00                                   delta time +0  (tick 0)
0026  FF 51 03 09 27 C0                    meta: tempo 600000 us per beat = 100 BPM
002C  00                                   delta time +0  (tick 0)
002D  C0 0E                                program change on ch 1: Tubular Bells
002F  00                                   delta time +0  (tick 0)
0030  90 4C 64                             note on E5 on ch 1, velocity 100
0033  60                                   delta time +96  (tick 96)
0034  4C 00                                (running status) note off E5 on ch 1 (a note-on with velocity 0)
0036  00                                   delta time +0  (tick 96)
0037  48 50                                (running status) note on C5 on ch 1, velocity 80
0039  81 40                                delta time +192  (tick 288)
003B  48 00                                (running status) note off C5 on ch 1 (a note-on with velocity 0)
003D  00                                   delta time +0  (tick 288)
003E  FF 2F 00                             meta: end of track
```

What to look for:

- **Chunks.** A MIDI file is chunks: four ASCII letters, then a 4-byte big-endian length, then that many bytes. `MThd` is always 6 bytes long. Each `MTrk` holds one track.
- **Delta times.** Every event starts with how many ticks to wait since the previous one, written as a **variable-length quantity**: 7 bits per byte, and a high bit of 1 means another byte follows. `60` is 96 (one beat at 96 ticks per beat). `81 40` is `0000001 1000000` = 192 (two beats). Up to 127 fits in one byte; the biggest allowed, `FF FF FF 7F`, is 268,435,455 ticks.
- **Meta events** start with `FF`, then a type (`03` name, `51` tempo, `2F` end of track), then a VLQ length. Tempo is microseconds per quarter note in 3 bytes: `09 27 C0` = 600,000 = 100 BPM.
- **Channel events.** The high nibble is the command and the low nibble is the channel: `C0` is "program change, channel 1" and `0E` is 14, Tubular Bells in General MIDI. `90 4C 64` is "note on, channel 1, note 76 (E5), velocity 100".
- **Running status.** If the next event has the same status byte, you can leave it out. And a note-on with velocity 0 counts as a note-off, so after the first `90` every note event is just two bytes. This is why 1980s MIDI cables could keep up.

## THE FORGE

- `vlq()` / `read_vlq()` encode and decode delta times.
- `Track` collects events at absolute ticks. `encode()` sorts them (meta first, then note-offs, then note-ons, so a repeated note can stop and start on the same tick), converts to delta times, applies running status, and appends end-of-track.
- `write_smf()` writes the `MThd` header (format 0 for one track, format 1 for several) and glues the `MTrk` chunks on.
- `parse()` reads it all back, running status included, checking chunk types and lengths and that every track ends properly. It also records which bytes produced each field, which is where the hex dump comes from. `MidiFile.notes()` pairs ons and offs into notes.

## TESTS

```sh
python3 projects/midi-forge/test.py     # 18 tests
```

These cover: the VLQ examples from the SMF spec (all twelve, from `00` to `FF FF FF 7F`) plus overflow and truncation errors; note names; the exact header bytes; running status and velocity-0 offs making files smaller while parsing back to the same notes; off-before-on ordering; tempo and pitch bend round trips; the reader rejecting broken files (wrong magic, wrong chunk, truncated, a lying length); the hex dump covering every byte exactly once; the committed `.mid` files matching what the forge makes now; chunk lengths adding up; every note-on getting its note-off; the march really having five tracks and drums on channel 10; and the waltz really bonking twice and wobbling.
