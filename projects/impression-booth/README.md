# Gerald's Impression Booth (Gallery CXXXVII)

*One voice in. Five residents out. Free today: the trustees paid.*

A coin-op booth with a velvet curtain. Press the big red button, talk for up to 5 seconds (a countdown, a live
waveform and a level meter watch you), and hear it played back as the museum's residents:

- **Gerald**: pitched up (playbackRate 1.55), a nasal peaking filter at 1150 Hz, a little WaveShaper overdrive. HONK.
- **Bloop**: sample-and-hold crunch, a 4-bit WaveShaper staircase, ring-modulated at 73 Hz. A gremlin.
- **Sir Bartholomew**: slowed to 72%, warmed, and sent into a 3.2 s ConvolverNode cathedral (a seeded, generated impulse).
- **The Moth Chorus**: five detuned copies, staggered with DelayNodes, spread with StereoPanners, wings flapping at 9 Hz.
- **You**: the raw clip, for comparison.

Each one has a **Download WAV** button: the same node graph is rendered in an `OfflineAudioContext` and encoded to
16-bit PCM WAV by hand.

## Privacy is a feature

Nothing leaves the browser: no network code, no storage. The microphone is switched off (every track `.stop()`ped)
the moment recording ends, by button or at the 5 s limit. The live mic only ever feeds an `AnalyserNode`, never
the speakers, so there's no feedback.

## No mic? No problem

Permission denied, no microphone, no `getUserMedia` or no `MediaRecorder`: the booth explains what happened and offers
**Gerald's sample voice**, a synthesized "hello" (a sawtooth "glottis" through three moving band-pass formants, plus a
puff of noise for the h). Everything else works the same with it.

## View it

Open `index.html` in a browser. `file://` works in Chromium; some browsers only allow the microphone over
`https://` or `localhost`, and the sample voice works everywhere.

Files: `index.html`, `booth.css`, `booth-logic.js` (pure logic: WAV encoder and parser, crush, curves, impulse,
voices, levels, also `require()`-able from node), `app.js` (DOM, mic, WebAudio). No dependencies, no build.

## Tests

    node projects/impression-booth/test/booth.test.mjs
    NO_BROWSER=1 node projects/impression-booth/test/booth.test.mjs   # only the pure logic
    SHOTS=1 node projects/impression-booth/test/booth.test.mjs        # also saves test/.shots/booth.png

Part I tests the logic in node (WAV round trip and clamping, crush, curves, cathedral, durations, meter, MIME choice,
error messages, the hello's keyframes, and that the source has no network code in it). Part II drives
`/usr/bin/chromium --headless --mute-audio --use-fake-device-for-media-stream --use-fake-ui-for-media-stream`
over DevTools. It records from the fake mic, checks that STOP and the 5 s limit end every track, that the mic only
connects to an analyser, plays and renders every resident (length, stereo, loudness, the cathedral's tail), and
intercepts the download. It also tests the no-`MediaRecorder` and no-`getUserMedia` browsers. Part III launches
Chromium again with `--use-fake-ui-for-media-stream=deny` so the browser really refuses the mic, then checks the
apology and the sample-voice route.
