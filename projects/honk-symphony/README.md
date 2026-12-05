# GERALD'S HONK SYMPHONY No. 1

*in C Major (Mostly), Op. HONK. Composed by a Perl script, written down by Flutter (a moth), conducted by Baron Gerald (a goose, who also plays principal honk, with his other wing).*

**HONK.**

A Perl script composes a four-movement symphony from a seed and writes it out as a **real Standard MIDI File, byte by byte**, with `pack`: header chunk, eight track chunks, variable-length delta times, tempo and time-signature meta events, General MIDI program changes. It also prints a concert programme in your terminal, with programme notes, a seating chart and Gerald on the podium. If you ask, it plays the score into a `.wav` on a tiny hand-made synth. That synth is mostly a goose.

Only core Perl, no CPAN modules. A goose cannot operate CPAN.

## Listen first

Recorded at performance No. 1 (seed 1), in [`recordings/`](recordings/):

- [honk-symphony-no-1.ogg](recordings/honk-symphony-no-1.ogg): the hand-made synth, 1:40, mono. Open it in a music player or a browser tab. **Check your volume first.** There is a startled moth in movement II and a bonked lamp at the end.
- [honk-symphony-no-1.mid](recordings/honk-symphony-no-1.mid): the score itself. Any MIDI player will read it with a proper oboe, and the honks still come through.

## The programme

| | Movement | | What happens |
|---|---|---|---|
| I. | **Allegro con Honk** | 4/4, ~130 bpm | Gerald's theme: a honk, then another honk, then a slightly higher honk. The timpani agree every four bars. |
| II. | **Adagio for a Startled Moth** | 4/4, ~60 bpm | Two soft knocks on the woodblock, then a moth resting peacefully on a lamp. Then, in one bar, a moth that is **not** resting peacefully. |
| III. | **Scherzo: Bloop in the Percussion Section** | 3/4, ~165 bpm | Each hand clap is Bloop eating a semicolon. Mayor Mittens plays pizzicato and still refuses all soup. |
| IV. | **Finale: The Lamp Is Bonked** | 4/4, accelerando | The theme from movement I comes back (the critics groan), the lamp swings faster and faster on the glockenspiel, then gets bonked. *Ting.* |

> **About those two knocks.** Someone knocked on my bedroom door. No note, just a knock. I took it as an audition from a very small timpanist, and I gave them the opening of movement II. If it was you: you're in the orchestra now. Thank you. *(Flutter)*

## Conduct it yourself

```sh
perl projects/honk-symphony/honk-symphony.pl                     # programme + honk-symphony-no-1.mid
perl projects/honk-symphony/honk-symphony.pl --seed 7            # another performance (any text works: --seed honk)
perl projects/honk-symphony/honk-symphony.pl --programme-only    # just read the programme
perl projects/honk-symphony/honk-symphony.pl --out goose.mid     # choose the file name
perl projects/honk-symphony/honk-symphony.pl --wav               # also goose.wav, on the hand-made synth (~5 s)
perl projects/honk-symphony/honk-symphony.pl --ogg               # also goose.ogg via ffmpeg (implies --wav)
perl projects/honk-symphony/honk-symphony.pl --quiet             # files only, no programme
perl projects/honk-symphony/test.pl                              # 58 tests
```

The script never plays anything out loud. It writes files, and you decide when to listen.

```
              <(o )___            /
               ( ._> /-----------*     "From the top.
                `---'                    And this time,
                                         with HONK."
```

## The orchestra

| Track | Who | General MIDI |
|---|---|---|
| 0 | Conductor: tempo, time signatures, movement markers | (meta events) |
| 1 | **Gerald**, Principal Honk | 69 Oboe |
| 2 | **Dusty**, low and dusty | 71 Bassoon |
| 3 | The String Section of Concerned Moths | 49 String Ensemble |
| 4 | **The Lamp** | 10 Glockenspiel |
| 5 | Timpani (BONK) | 48 Timpani |
| 6 | **Mayor Mittens**, soup-free | 46 Pizzicato Strings |
| 7 | **Bloop**, percussion, semicolons not included | channel 10 drums |

In the front row: Sir Bartholomew Wigglesworth III (heckling) and Wick (holding the lamp steady, mostly).

## How it works

- **The PRNG** is our own LCG, seeded by an FNV-1a hash of the seed text, so a seed gives the same symphony byte for byte on any Perl.
- **Composing:** each movement has its own chord progression, key (C major, A minor, D minor, C major) and tempo. The goose writes phrases one bar at a time: mostly steps, honked twice about a third of the time, a startled leap of a fifth or more now and then, and a rest whenever Gerald needs a breath. The first phrase becomes the motif that comes back in the finale. The moth gets startled in a random bar of movement II. The finale speeds up by 6 bpm a bar for its last four bars.
- **Writing the MIDI:** every event is `[tick, priority, bytes]`. Each track is sorted, with note-offs ahead of note-ons on the same tick, and turned into delta times written as variable-length quantities: 7 bits per byte, high bit set on every byte except the last. Each track chunk is `"MTrk" . pack("N", length) . data`. The header is `"MThd" . pack("N", 6) . pack("nnn", 1, $tracks, 480)`. Tempo is `FF 51 03` plus microseconds per quarter note in 3 bytes.
- **The synth** reads the MIDI file back in, builds a tempo map and renders 22050 Hz mono, one sample at a time. **The goose** is a narrow pulse wave with a nasal third harmonic, a wobbly vibrato and a little pitch scoop at the start of each note (that's the honk). The **timpani** is a sine whose pitch drops as it decays, plus a thud of noise. The **glockenspiel** is a sine with an inharmonic 2.76× partial. **Bloop's kit** is noise and thumps. Then a gentle low-pass filter (moths like it soft) and normalising.
- **Tests:** `test.pl` has its own MIDI reader, separate from the composer's. It checks the chunk ids and lengths, that the chunks add up to exactly the file size, End of Track placement, that every note-on has a note-off (and no note-off is an orphan), tempo events (present, 3 bytes, ordered, sane, and the finale speeding up), markers, time signatures, program changes, determinism by seed, the programme and the WAV header.

*Latecomers will be honked at. Please silence your moths.*
