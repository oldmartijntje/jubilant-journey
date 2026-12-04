# THE CLAW (Claw-O-Rama)

The museum's claw machine. It has had a long day.

Open `index.html`. No build, no deps (just the museum's `fa-omp` icons).

## How to play

- **INSERT COIN** (or `C`) adds a credit. Credits are saved, like a grudge.
- Press an arrow / `◀ ▶` or **DROP** to start a go: **30 seconds** to aim.
- **DROP** (`↓` / `space`): the claw goes down, clunks, closes, lifts, wobbles home and lets go over the PRIZE chute.
- If the timer hits zero, the claw drops itself, resentfully.

## The claw

Grip strength is rolled fresh each go (8 to 80%) and gets halved if you grab
off-centre. The claw wobbles like a pendulum when it moves, and the more it
swings the more likely it is to "remember an email it forgot to send". Low grip
at the top of the lift means the classic Limp Claw.

## Prizes (and how they misbehave)

| Prize | Behaviour |
|---|---|
| Plush Gerald | HONKS when grabbed. Honks again when won. |
| Plush Semicolon | Two pieces; slips through the prongs ~88% of the time. |
| Tiny Tram, Soup Can, Rubber Duck, Esc Keycap | Behave, mostly. Fall off, mostly. |
| Plush Bloop (rare, one per pile) | Sees the claw coming and burrows under the pile; wriggles free mid-lift. |

Wins go on the **prize shelf** (localStorage `claw-shelf`).

## Sound

All Web Audio, silent until your first click or key: an original 8-bar
chiptune loop, claw whirr, clunk, coin blips, win jingle, a sad trombone-ish
lose, Gerald's honk and the Bloop's squeak. `M` or the speaker button mutes.

No lamps were harmed; the cabinet runs on sheer optimism.
