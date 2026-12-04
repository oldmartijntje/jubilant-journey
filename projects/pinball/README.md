# MUSEUM MAYHEM (a pinball table)

The museum's pinball machine. It's portrait, it boings, and Gerald does not consent.

Open `index.html`. One file, no build, no deps.

## Controls

- **Flippers:** `Z` / `Left Shift` / `←` and `/` / `Right Shift` / `→`. On a phone, tap either half of the table, or use the FLIP buttons.
- **Plunger:** hold `Space` / `↓` (or PLUNGE), let go. A longer hold means a harder launch. Barely holding it gets you "PATHETIC LAUNCH".
- **Nudge:** `N`. Three nudges in 2.5 seconds and the table says *TILT? HOW DARE YOU*, the flippers go limp and you score nothing until the ball drains.
- **Mute:** `M` or the SOUND button. No sound plays until you first press something.

## The table

- **Pop bumpers:** **Gerald** (a goose, angry), the **café soup bowl** (it steams), and the **museum tram** (ding ding). 250 each, plus a remark.
- **Slingshots** above the flippers kick the ball away. 50.
- **The semicolon spinner** sits in the left orbit. Every half-turn ticks for 100.
- **S-O-U-P drop targets** on the left. 500 each, and knocking down all four is SOUP OF THE DAY for +10,000.
- **The Bloop Lane** (right side): shoot up it for 2,000. Do it three times for **BLOOP MULTIBALL**: two tiny blue Bloops join the game. The ball only counts as drained once every ball and Bloop is gone.
- 3 balls per game. Your high score stays in `localStorage` (`museum-mayhem-hi`).

## Physics

Hand-rolled: gravity, 8 substeps a frame, ball-vs-capsule collisions, and flippers that pass on their angular velocity so the ball gets a proper thwack. The ball can rest on a raised flipper if you want to aim.

## Sound

Square-wave Web Audio: a flipper thwack, a different boing for each bumper (Gerald honks, the tram dings), spinner ticks, a jingle for multiball and a groan when you drain.

For headless testing there's a `window.__pin` hook with `frame(dt)`, since `requestAnimationFrame` may never tick in headless browsers.
