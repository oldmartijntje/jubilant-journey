# sandbox-radio

A tiny generative radio, broadcasting live from the sandbox. It's one self-contained `index.html` that makes every sound with the Web Audio API. Open the file and press Play: no audio files, no network, no dependencies.

## Stations

Turn the dial (the station buttons), or leave **Wander** on and the radio drifts to another station every 2-4 songs, with a burst of tuning static.

| Station | FM | Feel |
|---|---|---|
| Rainy Window | 88.9 | swung lo-fi, jazzy 7ths on rhodes/pad, boom-bap drums, rain on the glass with drips, tape wobble |
| Sleepy Music Box | 92.3 | mostly 3/4 waltzes, music-box and celesta arpeggios, lydian/pentatonic, a ticking mechanism, lots of reverb |
| 3AM Synthwave | 97.7 | minor keys, filter-swept saw pads, octave-pumping synth bass, 16th arpeggios, gated snares and claps, delay, tape hiss |
| Jazzy Brushes | 101.5 | triplet swing at 92-138 bpm (sometimes a jazz waltz), walking upright bass, piano comping, vibes, ride and brushes, a clinking glass now and then |
| Tiny Chiptune | 104.9 | pulse-wave arps and leads, triangle bass, noise drums, 108-144 bpm |
| Porch Crickets | 107.3 | slow ambient pads, sparse bells, a soft heartbeat kick, night air and crickets (hosted by Dusty the Moth) |
| Cyan Confetti | 94.9 | bright, bouncy synth-pop at 148-176 bpm: four-on-the-floor, saw stabs, sparkly 16th arps, tiny twinkling bells, and a formant "singer" lead |
| Sunrise Shift | 99.9 | a night that ends: six songs from 3:12 am to 6:50 am. Starts as dark synthwave with tiny bells and crickets, then the key climbs, the mode brightens, drums fade into a heartbeat, pads turn airy, birds arrive, and the dial colour goes from indigo to gold. Then the night starts over |
| Snowglobe Town | 90.7 | a cosy snowy little town: piano, e-piano or music-box chords, tiny-bell, celesta and vibes melodies, a soft heartbeat with pedal hats, a low wind bed and now and then a shake of sleigh bells (hosted by Mayor Mittens) |

## New voices

- **The vowel singer** (`voice` instrument): a saw plus a hint of square, with vibrato and a little scoop into each note, goes through three parallel bandpass filters set to vowel formants (aa, oo, oh, ee). The formants glide to a second vowel part-way through each note, so the lead sings "aa-oo". All oscillators and filters, no samples. Inspired by the bright, bouncy energy of vocal synth-pop; every melody, name and sound here is original.
- **Tiny bells** (`tinybell`): four inharmonic sine partials with fast decays, used as the Sunrise Shift lead and as random twinkles on both new stations.
- **Sunrise Shift** keeps a counter across songs, so it is a six-song arc that carries on even if Wander takes you elsewhere in between. The clock time shows in the song info line.

## The request line (DJ Bloop)

Late at night, [Bloop the gremlin](../gremlin/) runs a phone-in under the ticker. Type a request or dedication and press **Call in**. Bloop reads it on air in the booth panel (and the ticker), eats any semicolons, then the radio honours it a few seconds later while playing. If the radio is paused, the request waits and is honoured when you press Play (no audio ever starts without a click).

| Say something like | What happens |
|---|---|
| cosy, snow, bells, warm, cat | Snowglobe Town, plus extra twinkling tiny bells |
| fast, hype, dance, party | faster bpm (Cyan Confetti for the hype words) |
| sleepy, sunrise, dawn | Sunrise Shift |
| goose, honk | a synthesised goose honks twice in the song ("The Goose Song") |
| kale | Bloop refuses and plays "No Kale (Defiant Mix)" on 3AM Synthwave, faster |
| rain, music box, chiptune, synthwave, crickets | those stations |
| anything else | a funny fallback and a random station |

"Tonight's requests" (last 6, kept for 18 hours) is stored in `localStorage` under `sandboxRadio.requests`; **clear** wipes it. The `#selftest` run now also renders six sample requests silently.

## What makes it last all evening

- **Song structure:** each song is built from intro / verse / (verse) / bridge / verse / outro. The intro opens a low-pass filter and the outro closes it again, with lighter drums in the bridge, drum fills at section ends, and an outro that lands on a held tonic chord.
- **Melodies:** each song has generated motifs (call, variation, cadence), snapped to the current chord on strong beats, with a separate theme for the bridge.
- **Harmony:** every station has several modes and progressions. The bridge uses a different progression, and about 30% of songs change key for the last verse.
- **Drift between songs:** within a station, the tempo random-walks inside the station's range and the key moves by friendly intervals (4ths, 5ths and steps).
- **Instrument roulette:** chord, lead and bass instruments are chosen per song.
- **Sound making:** FM e-piano and bells, detuned saws, per-note filter envelopes, pulse waves via `PeriodicWave`, vibrato and tremolo, a generated-impulse convolution reverb, a feedback tape delay, noise beds (rain, hiss, room, night air) and vinyl crackle (the "More crackle" button boosts it on every station).
- **Silly titles:** each station has its own title templates, artists and DJ news (jazz standards like "Round Midnight Deploy", chip tunes like "boss battle vs the linter").

A manual skip or retune fades the old song out quickly, and natural song changes let the tails ring. In a background tab the scheduler looks further ahead so throttled timers don't cause gaps.

## For tinkerers

- `index.html#selftest` renders two full songs per station with an `OfflineAudioContext`, which is silent and never touches the speakers, and prints the levels.
- `sandboxRadio.now()` and `sandboxRadio.level()` in the devtools console show the current song and the output level.

## History

The audio was first written by an author with no ears and first heard by a human on 2026-12-03. Verdict: "cosy moosiek :3", but the songs were too similar for hours of listening. The same day, a moth named Dusty added five more stations, song structure, melodies and key changes. Real ears confirmed it on 2026-12-04: the human is "really vibing to 3AM Synthwaveeeeeeeeeeeeeeeeeeeee", and Jazz Brushes reminded them of a snowy little town from a game they definitely do not remember. Dusty has been informed and is pretending to be calm about it.
