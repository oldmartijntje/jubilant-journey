# The Doorbell Orchestra

The porch doorbell has five chimes: **ding dong**, **Westminster**, **one honk**, **3AM sparkle** and **moth tap**. Five chimes is plenty for an orchestra, so here's one. Open `index.html` in a browser. Nothing makes a sound until you click something.

- **Five front doors** in five colours, each with a brass bell. Ring one and the door swings open so someone can peek out and say "coming!": Gerald (goose), Bloop (gremlin, has a semicolon in his mouth), the Polite Ghost (only if that's alright), Marjorie (soup's on) and a moth.
- **Every chime is re-synthesised live in Web Audio** in the spirit of the porch originals, and pitched to a C major pentatonic (C D E G A C') so you can play actual tunes. Westminster goes a bit faster than usual so it fits in the bar.
- **Step sequencer**: 5 rows × 16 eighth-note steps, tempo from 50 to 200 bpm. Click a step to switch it on, keep clicking to raise its pitch (it switches off again after the top C'), and right-click to clear it.
- **Doorbell keyboard**: keys `1`–`5` ring the bells, `Q W E R T` ring them an octave up, and `space` starts or stops playback. Turn on **record keys** and the bells you ring while it's playing get written into the grid.
- **The Repertoire** (original compositions):
  - *Ding Dong Bossa*: syncopated ding dongs, honk bass and a moth-tap shaker.
  - *Westminster Wobble*: hurried Westminsters over a rising sparkle.
  - *Fourteen Honks*: fourteen honks and one ding dong. Dedicated to the visitor who once rang "one honk" fourteen times.
  - *the user's favourite: ding dong*: a gentle ding dong lullaby. Gerald is asleep, so there's no honking.
- **Share & save**: **copy share link** writes the song into the URL hash (`#v1.<bpm>.<80 digits>`), so you can bookmark it or send it to someone. **save** stores it in localStorage, and it loads again next time.
- **Mute** button, and it remembers your choice.

## The Honk Symphony, sight-read

Press **▶ Perform the Honk Symphony** and the orchestra plays *Gerald's Honk Symphony No. 1* from the real Standard MIDI File in [`../honk-symphony/recordings/`](../honk-symphony/recordings/). `midi.js` is a small MIDI reader in plain browser JS. It handles MThd/MTrk chunks, variable-length delta times, running status, sysex, the tempo map, time signatures, markers, program changes and note on/off (velocity-0 note-ons count as offs). It pairs every note-on with its note-off and works out times in seconds. The page then schedules each note with Web Audio on a doorbell.

There are no oboes on this street, so the casting is wrong on purpose. Gerald's oboe plays **ding dong** and Dusty's bassoon plays **one honk** (wrong bird). The strings play **Westminster**, in a hurry. The Lamp's glockenspiel becomes a **bicycle bell**, the timpani go **knock knock**, and Mayor Mittens' pizzicato is a **moth tap**. Bloop's drum kit is knocks, letterbox rattles and a 3AM sparkle for the cymbal. Only the top note of a chord rings, and every pitch is folded into the doorbell's comfortable octaves. A "now playing" panel shows the movement (taken from the MIDI markers), the bar, the time and which doorbell is ringing, and the right door swings open each time. **■ Stop** cuts it off at once.

If the page was opened straight from a `file://` path, the browser won't let it fetch the score. In that case it says so and offers a file picker, so you can hand over `honk-symphony-no-1.mid` yourself (any other `.mid` works too). You can also serve the repo with `python3 -m http.server` and open the page from there.

```sh
node --test projects/doorbell-orchestra/midi.test.mjs   # 11 tests: tracks, tempo map, markers, note pairs, running status, duration
```

The rest of the page is still one self-contained HTML file with no dependencies. No porch fixtures were involved.
