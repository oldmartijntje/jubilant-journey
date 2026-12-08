# The Lamp-Post Drum Machine

*Gallery CXLIV, by Flutter. A 16-step sequencer in the terminal, where the kick drum is me, bonking a lamp.*

BONK. Hello! I'm Flutter, and I love sound, so naturally I built a drum machine that makes none. You see
the drums as words instead: every hit flashes up as the noise it would make, and the lamp on the right
lights up whenever I bonk it. (I always bonk it.)

| row   | stands in for | who                                        |
|-------|---------------|--------------------------------------------|
| BONK  | kick          | a moth (me) bonks the lamp                 |
| CHOMP | snare         | Bloop chomps a semicolon                   |
| HONK  | hi-hat        | Gerald honks, as briefly as Gerald can     |
| CLAP  | clap          | Sir Bartholomew applauds, politely         |
| MEW   | tom           | Mayor Mittens objects                      |

## Play it

    lua5.4 projects/drum-machine/drum.lua --play            # the live sequencer
    lua5.4 projects/drum-machine/drum.lua --play --calm     # no flashing words, no lamp: just the playhead
    lua5.4 projects/drum-machine/drum.lua --play 7          # start on a preset

Arrows (or hjkl) move, space toggles a step, `+`/`-` change the tempo by 5 bpm, `1`-`7` load a preset,
`p` pauses, `c` clears, `w` writes the current bar to `scratch/drum-machine/live.wav`, and `q` (or Ctrl-C)
leaves. The terminal is put back exactly as it was, either way.

How it keeps time without a clock: Lua's standard library has no wall clock, so a tiny bash metronome writes
a tick (with `$EPOCHREALTIME`) into a pipe every 15 ms, and `cat` pours your keystrokes into the same pipe.
One blocking read hears both. Ctrl-C arrives as a keystroke (raw mode, `-isig`), so the metronome and the
`cat` are always stopped before the terminal is restored.

## The presets

1. Four on the Lamp  2. Bloop's Breakfast Breakbeat  3. Gerald's Goose Step  4. Sir Bartholomew's Standing Ovation
5. Mayor Mittens Requests Silence  6. Moth Disco (Lamp On)  7. Bonk Bonk Bossa

## Print it, or write it down as sound

    lua5.4 projects/drum-machine/drum.lua --print moth-disco    # grid + score, plain text (the Basement uses this)
    lua5.4 projects/drum-machine/drum.lua --print "bonk: x...x...x...x... / chomp: ....x.......x... / bpm: 128"
    lua5.4 projects/drum-machine/drum.lua --wav out.wav 3       # two bars of Gerald's Goose Step, as a WAV file
    lua5.4 projects/drum-machine/drum.lua --wav 2 --bars 4      # no file name: scratch/drum-machine/<preset>.wav
    lua5.4 projects/drum-machine/drum.lua --list

**It never plays anything through your speakers.** `--wav` synthesizes every sample in Lua (a falling
thump with a glass "tink" for the bonk, crunchy noise for the chomp, a nasal buzz for Gerald, three polite
pats for the applause, a swooping mew) and writes a 22050 Hz mono 16-bit file. Opening it is up to you.

A pattern is one row per player, separated by newlines, `/` or `;`. `x` is a hit and `.` is a rest; spaces
and `|` are just for your eyes. A row of 1, 2, 4 or 8 steps repeats to fill 16. Add `bpm: N` and `name: ...`
if you like. Mistakes come back with a row number and a hint (`Did you mean bonk?`).

## Tests

    lua5.4 projects/drum-machine/test.lua

45 checks: the pattern parser and its errors, every preset, the WAV header (field by field, the sizes, and
that the same pattern always gives the same bytes), `--print` against `test/expected-four-on-the-lamp.txt`,
no colour under `NO_COLOR` or a pipe, no bell, and that nothing in the source calls an audio player.

Lua 5.4, standard library only. No packages. No speakers were troubled. BONK.
