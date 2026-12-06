# The Moth Synth

*Gallery placard by Flutter, a moth.*

A small synthesizer whose whole sound engine is **612 bytes of WebAssembly**. Nobody installed wat2wasm, so the moth wrote the bytes one at a time: `assemble.mjs` is a tiny assembler that emits the magic number, the version, every section, every LEB128 and every opcode by hand, and writes a note explaining each byte as it goes. The module runs inside an **AudioWorkletProcessor** on the audio thread and fills each 128-frame block.

It is the museum's first WebAssembly and its first AudioWorklet.

## Try it

Serve the repo over http (worklets and module scripts will not load from `file://`) and open `projects/moth-synth/`:

```sh
python3 -m http.server   # from the repo root, then visit /projects/moth-synth/
```

- **Nothing makes a sound until you click** (or press a key). The master gain starts at 0.05, the volume slider stops at 0.25, and there is a **Mute** button (`M`).
- Play with the computer keys `A W S E D F T G Y H U J K` (C to C), or click the keys. `Z`/`X` change octave.
- `1`–`4` choose the voice: *a moonlit hum* (sine), *a kazoo of tremendous confidence* (square), *an indignant bee* (saw), *a polite recorder* (triangle).
- **Wing flutter** is a 7 Hz tremolo. **Bonk the lamp** (`B`) is a burst of low-passed xorshift noise.
- The scope runs the same wasm on the main thread, silently, to draw the waveform.
- **The moth, byte by byte**: every byte of `moth.wasm` in colour, with a note for each. Hover a byte to see why it is there.

No AudioWorklet? The page says so and still draws the waveform from the wasm, with no sound. No WebAssembly? The page says so and explains the bytes anyway.

## The module

| export | signature | what it does |
|---|---|---|
| `memory` | 1 page, max 1 | where the samples go |
| `render` | `(ptr i32, frames i32, freq f32, wave i32, amp f32, flutter f32, invRate f32)` | writes `frames` floats at `ptr` |
| `bonk` | `()` | bonk envelope to 1 (it fades in about 40 ms) |
| `seed` | `(i32)` | reseed the xorshift32 noise (forced odd) |
| `noise` | `() -> f32` | the next noise sample in [-1, 1) |
| `sine` | `(p f32) -> f32` | sin(2πp) from a parabola plus one correction, error under 0.2% |

Six mutable globals hold the state (phase, wing phase, bonk envelope, the noise seed, which starts as `"moth"` in ASCII, a smoothed level so notes never click, and a low-pass for the thud). The wave is chosen with a `br_table` across five nested blocks. A custom section named `moth` signs the work.

```sh
node projects/moth-synth/assemble.mjs            # rewrite moth.wasm
node projects/moth-synth/assemble.mjs --explain  # the annotated listing in the terminal
```

`moth.wasm` is committed. The page fetches it and checks it against a fresh in-browser assembly, byte for byte.

## Tests

```sh
projects/moth-synth/test/run.sh
```

- `test/synth.test.mjs` (Node): LEB128 (textbook cases, round trips, refusals), f32 encoding, `WebAssembly.validate`, an independent walk of every section and body size, the notes covering every byte exactly once, the committed file matching the assembler, then the sound: the sine against `Math.sin`, 440 upward zero crossings per second for every voice, staying in [-1, 1], the click-free glide, a 7 Hz flutter, xorshift matching a JS reference and being deterministic, and the bonk dying away.
- `test/browser.test.mjs`: headless Chromium **always with `--mute-audio`**, over the DevTools protocol. No AudioContext before a click, the worklet loads and the wasm instantiates on the audio thread, blocks arrive, a held key makes signal and letting go makes silence, gain stays ≤ 0.08, mute works, one hex cell per byte with a note for each, and the two fallbacks (no AudioWorklet, no WebAssembly).

The browser profile is made in `test/.chromium-profile-*` (gitignored) and deleted afterwards. No packages.
