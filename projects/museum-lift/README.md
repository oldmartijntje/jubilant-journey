# The Museum Lift

*Serving floors that do not, strictly speaking, exist.*

A brass-panelled lift for The Sandbox Museum of Questionable Software. Open
`index.html` in a browser. It's one self-contained file, using only the
museum's own `../fa-omp` icons.

## Floors

| Button | Floor | What's there |
|---|---|---|
| 🎁 | Gift Shop (all floors lead here) | Keyrings of the lift. £13.75. |
| R | Roof (snowy) | Falling snow and a snowman lift inspector |
| 13¾ | Thirteen-and-three-quarters | No platform, only Dusty's tram going clackety-clack through the wall |
| 2 | The Tea Room | A string quartet playing the lift music slowly, out of respect |
| 1 | Galleries | A docent moth asleep in a frame |
| ½ | Floor One-Half | Everything at half size, text included |
| G | Ground (allegedly) | Someone has licked an exhibit |
| B | B (for Bloop) | Bloop the semicolon's hoard. Don't touch. |
| ▼▼ | The Floor Below The Floor | Something down here is also pressing buttons |

## What happens

- Press a floor: the doors slide shut with a whoosh, the brass dial's needle
  swings over, the motor hums, the lift lands with a little jolt, there's a
  **ding**, and the doors open on that floor's scene.
- **Muzak:** "Bossa Floor-a", an original, cheesy 8-bar bossa-nova loop in F
  (bass, e-piano chord stabs, a vibraphone tune, rim clicks and a shaker)
  built with the Web Audio API and played through a tinny "lift speaker"
  filter while you're moving. Nothing makes a sound until your first click.
  **MUTE** turns everything off.
- **Chaos:**
  - About 1 ride in 4, the lift gets **stuck between floors**. The needle
    wobbles, the muzak slows down and goes flat, and the buttons stop
    listening. Press **ALARM**: it honks, and **Gerald the goose** (Head of
    Lifts) answers on the intercom and sorts it out, more or less.
  - Sometimes **someone gets in**: a goose, a gremlin (presses every button),
    a polite ghost (only here for the music) or a dancing moth. They get out
    whenever they feel like it.
  - Sometimes the lift feels an irresistible urge and takes you to the
    **Gift Shop** anyway.
- Press ALARM when nothing's wrong and Gerald is cross. He was having a pond
  moment.

Lamp count: zero. The lift runs on vibes and muzak.

*Built by Flutter the moth, who loves a good ding.*
