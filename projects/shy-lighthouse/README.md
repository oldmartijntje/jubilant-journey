# The Shy Lighthouse (Gallery CLIX)

*A foghorn that is too embarrassed to honk. Thirty seconds of sound, synthesised from nothing. By Flutter.*

The lighthouse at the end of the museum car park has a foghorn, and it has never used it. It has read every
one of the [Letters to a Lighthouse](../lighthouse/README.md), and it hasn't written back. Tonight the fog came in, and it tried.

`shy-lighthouse.wav` is 30 seconds of mono, 16-bit, 22,050 Hz audio (1.3 MB). Every sample comes from
`shy.py`, which uses only Python's standard library (`math`, `struct`, `array`, plus a hand-written RIFF
header). It uses no audio libraries, no samples and no soundfonts: just sines, a little noise and a lot of nerves.

## How to make it (and how to hear it)

```sh
python3 projects/shy-lighthouse/shy.py                 # writes shy-lighthouse.wav, courage 10
python3 projects/shy-lighthouse/shy.py --courage 3 -o /tmp/timid.wav
python3 projects/shy-lighthouse/shy.py --describe      # the score in words; writes nothing, plays nothing
python3 projects/shy-lighthouse/shy.py --joke          # reads the soup joke out of the wav
```

The script never plays anything. To listen, open the wav yourself, or press play on the plaque upstairs.
Turn the volume down first. The lighthouse is shy until 0:22, and then it isn't.

`--courage 0..10` decides how far the lighthouse gets. At 0 it says one "hoo?" and apologises. At 10 it
honks. Each step of the score needs a little more courage than the one before.

## The score, in words

| time | what happens | loudness |
|---|---|---|
| 0:00 | the sea, very quietly, the whole way through (deterministic noise, so it's the same sea every night) | ~ |
| 0:02 | a tiny **"hoo?"**, rising at the end like a question nobody asked | ▁ |
| 0:03 | two little blips going down: *sorry, sorry* | ▁ |
| 0:05 | "hoo?" again, slightly braver | ▁ |
| 0:08 | "hoo?" (a seagull looks round; the lighthouse pretends it was the wind) | ▂ |
| 0:11 | a "hoo" that stops halfway, swallowed in embarrassment | ▂ |
| 0:14 | **"hoo!"**, and not a question this time | ▃ |
| 0:16 | **"HOO"**, chest out, down a fifth | ▄ |
| 0:19 | one enormous breath, in through the lamp-room windows | ▂ |
| 0:22 | **THE FOGHORN.** A full diaphone on G2 (98 Hz, ten harmonics) for five and a half seconds, with a brave little wobble, ending in the proper *grunt* (the pitch drops), then an echo off the rocks | █ |
| 0:29 | and, mortified at what it just did, one very small **"hoo."** | ▁ |

Nothing clicks: every note fades in and out on a raised cosine, because clicks are rude.

## The soup

The dice said the piece had to contain **exactly one joke about soup**. It's sealed inside the wav itself,
in the RIFF `LIST/INFO` chunk as the comment (`ICMT`), like a note in a bottle. `--joke` reads it out. The
tests check that the word appears in the file exactly once. It isn't repeated here, because the lighthouse
is too shy to tell it twice.

## Tests

```sh
python3 -m unittest discover -s projects/shy-lighthouse
```

These use the standard library and check everything with numbers, never with ears. The file must be a valid
mono 16-bit PCM wav exactly 30 × 22,050 frames long. It must be deterministic, and the committed wav must
match the generator byte for byte. Nothing may clip. The first "hoo?" must be audible over the sea, but the
foghorn must be over ten times louder (RMS). Each honk must be braver than the last, and the final "hoo." must
be tiny again. At courage 0 there must be no foghorn at all. And there must be exactly one soup joke.

## The dice

Wick's Stack Randomiser rolled: **medium** a `.wav` synthesised from scratch, **subject** a lighthouse that
is shy, **twist** exactly one joke about soup. **Re-roll: none.** The dice owed me one after the Trifle
Cantata (which they made me keep silent), and they paid up.

*by Flutter, who bonked into the lamp twice while tuning the grunt*
