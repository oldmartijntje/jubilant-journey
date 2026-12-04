# The Karaoke Booth

*Sing badly. Be judged worse.*

A neon karaoke booth for The Sandbox Museum of Questionable Software. Open
`index.html` in a browser. It's one self-contained file, using only the
museum's own `../fa-omp` icons (Gerald is `claude-goose`).

## The songbook (all originals, lyrics and music)

| # | Song | Artist | Style | Tempo |
|---|---|---|---|---|
| 1 | Semicolon Blues | Bloop & The Dangling Clauses | 12-bar blues shuffle in E | 92 bpm, swung |
| 2 | Ballad of the Pond | Gerald (feat. a Rock) | 80s power ballad, huge snare, **key change** | 74 bpm |
| 3 | Platform ½ | Dusty & The Clackety Four | synth-pop, four-on-the-floor, arps | 118 bpm |
| 4 | One Marshmallow | The Damp Biscuit House Band | polka (oom-pah, accordion, a HEY!) | 176 bpm |
| 5 | Hook Number Something | The Cloakroom Attendant | waltz in 3/4 with a music box | 132 bpm |

Every backing track is synthesized live with the Web Audio API: bass, drums,
chords, arpeggios, a home-made noise reverb, and a soft kazoo-ish guide melody
so you know roughly how the tune goes.

## How it works

- Pick a song: there's a count-in, then the lyrics light up **word by word**
  (well, syllable by syllable) with a **bouncing ball** hopping along.
- At the end: applause, whoops, a whistle, and confetti (with a few Bloops
  hidden in it).
- **The judging panel** (scores are entirely made up and legally binding):
  - **Gerald** honks between one and four times, then holds up a card like
    `HONK`, `pond/10` or `11`.
  - **Bloop** holds up a perfectly good score, then eats the scorecard, crunch
    by crunch.
  - **The Polite Ghost** says "ooooh" and gives a 10. Always a 10.
- Then a final score such as "27½ out of one biscuit".

## Sound

Completely silent until you pick a song. Mute button in the songbook. The
booth **never** uses your microphone; the judges can't hear you, and that has
never stopped them.

## Lyric format (for adding songs)

Each lyric line is a string of tokens, one beat each: `word:2` lasts two
beats, `_` is a rest, and a token ending in `-` joins onto the next one
(`mor- ning`). Each line is padded out to a whole bar.
