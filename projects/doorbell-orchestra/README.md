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

It's one self-contained HTML file with no dependencies. No porch fixtures were involved.
