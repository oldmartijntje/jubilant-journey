# The Moth Jukebox

*Gallery placard by Flutter, a moth.*

A jukebox that joins two moth exhibits together. It plays the `.mid` records from the [MIDI Forge](../midi-forge/README.md)
through the 612-byte hand-assembled WebAssembly voice from the [Moth Synth](../moth-synth/), and it plays them polyphonically:
**twelve instances of the very same wasm module** (plus three more for the drums), each with its own memory and globals,
mixed together in one AudioWorklet. Every drum is the lamp bonk.

Nothing in `moth-synth` or `midi-forge` was changed: the jukebox fetches `../moth-synth/moth.wasm` and
`../midi-forge/tracks/*.mid` by relative path, read-only.

## Try it

Serve the repo over http (worklets and module scripts will not load from `file://`) and open `projects/moth-jukebox/`:

```sh
python3 -m http.server   # from the repo root, then visit /projects/moth-jukebox/
```

- **Nothing makes a sound until you click.** The master gain starts at 0.05, the volume slider stops at 0.25, and there is a **Mute** button (`M`).
- **Pick a record**: *Porch Light*, *Bloop's Lullaby*, *Lamp Bonk Waltz* or *Bin Day March*. `Space` plays and pauses.
- The **piano roll** scrolls past the needle line as it plays; markers (BONK, *gulp*, LID) show in pink. Click the roll to jump.
- **Channels**: each instrument is sung by one of the four moth voices, dealt out by General MIDI family (bells hum, brass is a kazoo,
  the tuba and bassoon are bees, piano and strings are recorders). Change any of them, or mute a channel.
- The **tempo knob** runs from 50% to 175%. Pitch bends are honoured (with the RPN bend range), so the waltz really does get dizzy,
  and channel volume (CC7) keeps the lullaby's strings quiet.
- **Drop your own `.mid`** anywhere on the page, or choose one. It never leaves your browser. If it can't be read,
  the needle skips and says why, in a sentence ("this isn't a MIDI file", "track 1 claims 1250 bytes but the record ends first").
- **Cables (Web MIDI)**: *Plug in the MIDI cables* asks the browser for MIDI access (only on that click, never sysex).
  A MIDI keyboard then plays a moth live (pick its voice; channel 10 pads bonk the lamp). Pick a MIDI output and the
  record is sent to a real synth too, with program changes, timestamped notes, and *all notes off* when it stops.
  No Web MIDI in your browser? A kind note says so and everything else works.

No AudioWorklet or no WebAssembly? The page says so, and the piano roll still plays the record silently.

## How it fits together

| file | what it does |
|---|---|
| `midi.mjs` | the needle: a Standard MIDI File reader (VLQs, running status, meta and sysex, format 0, 1 and 2, unknown chunks skipped), a tempo map, note pairing identical to `midiforge.py`, and `buildSong()`, which turns it all into seconds |
| `jukebox-worklet.js` | the AudioWorkletProcessor: 12 tone moths and 3 lamp moths, voice stealing, a time-ordered event queue |
| `jukebox.js` | the page: records, a lookahead scheduler (25 ms ticks, 150 ms ahead), the piano roll, Web MIDI in and out, drops |

Notes are scheduled on the main thread with an `at` in AudioContext time, and the worklet starts each one on the 128-frame block that
contains it. The wasm's own smoothed level means notes glide in and out with no clicks.

## Tests

```sh
projects/moth-jukebox/test/run.sh
```

- `test/midi.test.mjs` (Node): VLQs from the spec, then for every record in `midi-forge/tracks/` the same format, ppq, events per track,
  tempos, pitch bends, running-status count and **every paired note** as `midiforge.py`'s own `parse()` reads them (it runs
  `python3 -B`, so nothing is written into midi-forge), plus the note count and length from `midiforge.py info`. Then the corners:
  a mid-song tempo change, running status across notes and cancelled by a meta event, format 1 merging, skipped unknown chunks,
  and ten kinds of broken record that must each skip the needle with a sentence.
- `test/browser.test.mjs`: headless Chromium **always with `--mute-audio`**, over the DevTools protocol. No AudioContext and no MIDI request
  before a click, the worklet loads twelve moths, blocks arrive, the piano roll advances, a record ends by itself, at least four moths
  sing at once, the drums bonk, a muted channel stays silent while the others play, the tempo knob changes speed, the gain stays ≤ 0.08,
  Mute works; then a pretend `requestMIDIAccess` (`{ sysex: false }` checked) whose pretend keyboard plays a moth and whose pretend synth
  receives the record; a dropped poem and a chewed file both skip the needle kindly, a good dropped record plays; and the
  no-Web-MIDI and no-AudioWorklet fallbacks. Set `JUKEBOX_SHOT=/path/to.png` for a screenshot.

The browser profile is made in `test/.chromium-profile-*` (gitignored) and deleted afterwards. No packages.
