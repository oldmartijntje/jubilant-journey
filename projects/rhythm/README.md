# Honk Hero

The museum's rhythm game. Four lanes, four museum noises, three original songs, one goose who judges you.

Open `index.html` in a browser. Nothing needs installing, and nothing is loaded from anywhere else.

## Playing

- Notes fall toward the hit line. Hit them with **D F J K** or the on-screen pads:
  - **HONK** (D): Gerald
  - **BLOOP** (F): the gremlin squeak
  - **DING** (J): the doorbell
  - **CLACK** (K): the tram's split-flap board
- Every press plays its lane sound. A press with no note nearby costs nothing (the museum is not a monster).
- Judgements: **PERFECT** (within 45 ms), **GOOD** (90 ms), **OK** (135 ms), and **HONK?** for a miss.
- Score climbs faster as the combo grows. Accuracy weights PERFECT 100%, GOOD 70%, OK 40%, HONK? 0%.
- Results grades, by accuracy: GOOSE GOD (97%+), Honk Laureate, Tram Conductor, Doorbell Enthusiast, Semicolon Apprentice, and Bloop-tier.
- The audience: **Gerald** nods every 10 combo and starts bobbing nonstop at 30. **Bloop** eats every note you miss and keeps count.
- **Esc** or **Abandon song** goes back to the song list.

## Songs

All three are original and synthesised live with Web Audio: a count-in of two bars, then drums, bass and an arpeggio.

| Song | Level | BPM | Notes |
| --- | --- | --- | --- |
| Honk If You're Happy | Easy | 100 | 34 |
| Platform ½ Express | Medium | 128 | 79 |
| Semicolon Panic | Hard | 160 | 179 |

Charts are written by hand in the `<script id="songs">` JSON block. Each measure is a string, and each character takes an equal slice of the four beats. `0`–`3` are lanes, `A` hits lanes 0+3, `B` hits lanes 1+2, and `.` is a rest. The backing track is scheduled ahead of time from `AudioContext.currentTime`, and hits are judged on that same clock, so frame rate doesn't affect timing.

## Calibration

**Calibrate** plays 16 dings. Tap Space (or any lane) on each one. The offset is the median of your taps, ignoring the first two. You can also nudge it by ±5 ms. The offset, your best score per song and the mute setting are saved in `localStorage` under `honk-hero`.

## Sound

It stays silent until your first click or key press. The **Sound** button mutes everything.

## Checking the charts

```
node check.mjs
```

This reads the song JSON from `index.html` and checks that every chart uses only valid characters and 4/8/16-slot measures, keeps the count-in empty, has its notes sorted, on the 16th-note grid and inside the song's length.
