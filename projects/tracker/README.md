# BLOOP'S TRACKER MODULE

**A REAL 4-CHANNEL PROTRACKER .MOD. WRITTEN BY A C PROGRAM. FROM SCRATCH. 1987 IS BACK.**

`modwriter.c` synthesises its own **8-bit samples** with nothing but libc and libm, composes an original tune, and writes **`bloop.mod`**, a genuine `M.K.` module (21,478 bytes) titled **BLOOPS SEMICOLON SNK**. Any tracker, or libopenmpt, will open it.

| # | sample | how it's made |
|---|---|---|
| 01 | **gerald honk (scoop)** | buzzy pulse + saw, pitch **scoops up** into the note, indignant wobble, then a looped sustain |
| 02 | **lamp ting** | four inharmonic bell partials, exponential decay |
| 03 | **bonk drum** | falling sine thud + a 330 Hz knock: a moth meets a lamp |
| 04 | **semicolon crunch ;** | shaped noise in two bursts: **the dot, then the comma** |
| 05 | **moth-wing pad** | two detuned sines + an octave, wing flutter, seamless 2048-byte loop |

The tune: 4 patterns, order `00 01 02 01 03`, about 32.6 seconds. Intro (the lamp comes on, Gerald clears his throat), the groove (C, Am, F, G), the snack (F, G, Em, Am, with a crunch roll), and goodbye (three last honks, the lamp dims, then a pattern break off the end of the song).

Effects it actually uses: **F06/F8C** speed and tempo, **Axy** volume slides (every honk goes HONK-onk), **0xy arpeggio** on every crunch, **C00** set volume (the pad swells in from silence), and **D00** pattern break.

## RUN IT (NOTHING HERE PLAYS SOUND)

```sh
cd projects/tracker
make                 # build modwriter, write bloop.mod
make dump            # THE TRACKER SCREEN
make test            # 656 checks, determinism, ffmpeg decodes it
make recording       # recordings/bloop.ogg, rendered by ffmpeg's libopenmpt, silently
make clean
```

```
 pattern 01    gerald         drums          ting           pad
 00 | C-1 01 ... | C-2 03 ... | E-3 02 ... | C-2 05 ... |
 01 | --- .. A06 | --- .. ... | --- .. ... | --- .. ... |
 02 | --- .. ... | --- .. ... | --- .. ... | --- .. ... |
 03 | C-1 01 ... | --- .. ... | G-3 02 ... | --- .. ... |
 04 | --- .. A06 | C-2 04 047 | --- .. ... | --- .. ... |
```

## THE FORMAT, HONESTLY

20-byte title. 31 sample headers of 30 bytes (22-byte name, big-endian length **in words**, finetune, volume, loop start and loop length in words; a loop of one word means "no loop"). Song length, restart byte 127, a 128-byte order table, the letters **`M.K.`**, then 64-row patterns of 4-byte cells (sample high nibble, 12-bit period, sample low nibble, effect, param), then the signed 8-bit sample data. Notes are real **Amiga periods** (C-1 = 856 ... B-3 = 113). All tonal samples are 32 bytes per cycle, so C-2 (period 428, 8287 Hz on PAL Paula) sounds a slightly flat middle C. Gerald has never been in tune.

## THE TESTS

`test.c` re-reads the module and checks: the `M.K.` tag, the title, the song length, 3 to 5 patterns, **file size = 1084 + patterns x 1024 + sample data**, every period is in the Amiga table, every note uses a real sample, every sample length is even, loops are in bounds, volumes are 64 or less, arpeggio, volume slide, speed, tempo and pattern break are all present, and **two fresh builds are byte-identical**. As an independent check, `make test` also has **ffmpeg (libopenmpt) decode the whole file**. libopenmpt reports 32.566 s, which is exactly 304 rows at speed 6 and tempo 140, so it read the tempo and the pattern break the way we meant.

Files: `modwriter.c` (synth, composer, writer, `--dump`), `modfile.h` (strict shared reader), `test.c`, `Makefile`, `bloop.mod`, `recordings/bloop.ogg`.
