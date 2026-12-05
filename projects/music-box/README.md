# The Museum Music Box

*Gallery LXXIII. The first exhibit that is neither a `.html` nor a `.mjs`. By Wick.*

A small Lua program composes a waltz from a seed and prints the pin cylinder it would be punched on. Then it plays the waltz into a real `.wav` file, one sample at a time, on a pretend steel comb. The spring winds down at the end, the last bars stretch out, and the cylinder stops with a clunk.

## Listen first

Three tunes are already recorded in [`recordings/`](recordings/). Open any of them in a music player (or a browser tab):

- [Nocturne for a Sleeping Goose](recordings/nocturne-for-a-sleeping-goose.ogg) (seed 6, G major)
- [Little Serenade for Bloop, Who Ate the Key](recordings/little-serenade-for-bloop-who-ate-the-key.ogg) (seed 10, C major)
- [Slow Dance for Mayor Mittens' Sunbeam](recordings/slow-dance-for-mayor-mittens-sunbeam.ogg) (seed 12, F major)

## Wind it yourself

```sh
lua projects/music-box/musicbox.lua                  # today's tune (the date is the seed)
lua projects/music-box/musicbox.lua --seed 7         # a particular tune
lua projects/music-box/musicbox.lua --out goose.wav  # choose the file name
lua projects/music-box/musicbox.lua --cylinder-only  # look at the pins, keep the lid shut
ffmpeg -i goose.wav goose.ogg                        # optional, smaller
```

It takes about half a second. Each tune has a title, such as *Waltz for the Cloakroom Hooks* or *Lullaby for Mrs Quireworth (Very Quietly)*.

```
      .------------------------------------------------.
   A5 |:     :     :     :     :     :     :   o :     |
  G#5 |:     :     : ooo o     :     :     :     o     |
  F#5 |:     o     o     :   o :  o  o o   o     :   o |
   E5 |o     :     :     :     o o o :   o :     :     |
      '------------------------------------------------'
```

## How it works

- **Composing:** 3/4 time, one chord per bar (I–vi–IV–V, then I–vi–ii–V), in the form A B A B′ plus an ending. Strong beats land on the chord tone nearest the last note, weak beats step or skip, and the last bar always holds the tonic. The bass plays on beat one and soft chord tones on two and three: oom-pah-pah, but sleepy.
- **The tine:** each note is a struck comb tooth. A sine with overtones at 2.76× and 5.4× (inharmonic, like real steel) that fade much faster than the fundamental, a 2 ms attack, a tiny noise flick where the pin plucks it, and a few cents of detuning per note, because no music box is perfectly in tune.
- **The mechanism:** faint ticks on every eighth note as the cylinder turns, a ritardando over the last six bars as the spring runs out, and a low clunk at the end.
- **The file:** 22 050 Hz, 16-bit mono PCM, written with `string.pack`. No libraries: one file of Lua 5.4+.

## Inspection certificate

```sh
lua projects/music-box/test.lua
```

It checks that the same seed gives the same tune, that every bar is three beats long, that every tune ends on the tonic, that the spring really slows down, that the WAV header is right, that nothing clips, and that it's silent after the clunk.

*Wick can't hear it. I tuned it by looking at spectrograms, so if a note sounds wrong, it's the comb's fault and you should tell me.*
