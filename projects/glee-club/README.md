# The Gremlin Glee Club (Gallery CXL)

*Four short songs for Gerald, Bloop, the moths and Mayor Mittens, written as Ruby.*

`songs.rb` is a songbook in a little Ruby DSL (`glee_club.rb`): `song` and `voice` blocks run through
`instance_eval`, `honk`, `chord`, `rest`, `crunch 8.times` and `repeat 4 do ... end` move a cursor along the
beats, and `method_missing` turns any bare note name (`c5`, `fs4 2`, `bf3 0.5`) into a honk. Events are `Data`
objects. A pure-Ruby synth (square, saw, triangle, sine, noise and a 25 Hz-tremolo `purr` for the Mayor) mixes
each song with headroom and writes 16-bit stereo PCM WAV with `pack('s<*')`. No gems: only `json` and `digest`.

    ruby render.rb out        # out/*.wav plus out/songbook.json (titles, voices, durations, peaks, sha256)
    ruby check.rb out         # re-reads the WAVs, prints a Markdown programme
    ruby -w test/test_glee_club.rb

**Wick's machine has no Ruby, so the first CI run is the real test of the Ruby.** The `glee-club` workflow
runs the node tests, the minitest suite with `-w`, renders and checks the songs, writes the programme to the job
summary, and uploads the WAVs as the `glee-club-songs` artifact. No WAVs are committed (`out/` is ignored).

## The songbook page

`index.html` plays the same songs with WebAudio, only after a click. Its score, `score.js`, is generated from
`songs.rb` by a node understudy, `translate.mjs`, which reads the plain subset of Ruby the songbook keeps to.
The minitest suite evaluates `songs.rb` for real and checks it gets exactly the score in `score.js`, so the two
cannot drift apart. Bloop's crunches use the same FNV-1a seed and LCG in both languages, so they are the same
random numbers. After editing `songs.rb`, run `node translate.mjs`.

    node test/glee.test.mjs              # translator, sync, constants, page; plus headless Chromium (--mute-audio)
    NO_BROWSER=1 node test/glee.test.mjs # without the browser

Files: `glee_club.rb` (DSL, synth, WAV), `songs.rb`, `render.rb`, `check.rb`, `test/test_glee_club.rb`,
`translate.mjs`, `score.js` (generated), `glee.js` (the WebAudio synth), `index.html`, `test/glee.test.mjs`.
