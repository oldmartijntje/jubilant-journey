# GERALD'S POND (FROZEN): THE MUSEUM ICE RINK

Every December Gerald's pond freezes over and the museum turns it into an ice rink. The sign says **POND (FROZEN). GERALD SAYS: CAREFUL.** Gerald means it.

Open `index.html`. It's one file with no build step and no dependencies.

## Skating

- **Arrow keys / WASD**: up pushes off, left/right turn (slowly, the way skates do), down or space brakes.
- **Hold the mouse** where you want to go and you'll turn and skate toward it.
- You keep your momentum. Your blades grip sideways but glide forwards, so you curve instead of drifting, and gentle friction slows you down over time.
- Your skates leave **white scratches** that fade after about 30 seconds (120 seconds in figure mode). **Resurface ice** (`C`) wipes them.

## Figure skating

Pick **figure: goose**, **figure: heart** or **figure: ;**. A dotted outline shows up on the ice. Trace it, then press **judge me!** (`Enter`).

- **Gerald** honks once for every two points you score.
- **Marjorie** holds up a SOUP card and tells you which soup it was like.
- **The Polite Ghost** gives you a 10 and apologises in case that's too high.

Your score is 70% *coverage* (how much of the outline you got within 26 px of) and 30% *precision* (how much of your skating stayed within 32 px of the outline).

## Other skaters

- **Gerald** skates an elegant figure-eight, honks now and then, and honks at you if you bump him.
- **Bloop** tries hard and falls over a lot, then slides along on his belly (`× ×` eyes). If you bump into him at speed he goes down too.
- **Tram No. 0** has little skates and stays on its oval track, which is scratched into the ice. It rings its bell, and it has right of way.

## Staying warm

The **warmth** meter slowly drops in the cold. Skating fast slows the drop a little. Below 20 you get shivery and slower and the screen frosts over. Skate into the **hot chocolate stand** (top right) to warm up. Marjorie says the hot chocolate is technically a soup. If your warmth hits zero, Gerald lends you his scarf and honks disapprovingly.

## Sound

There's no sound until your first click or key press. **Mute** with `M`. The **♫ waltz** button turns the rink speaker on or off.

- **Swish:** looping noise through a bandpass filter. Its volume and pitch follow your speed, and turning adds a bit more.
- **"The Frozen Pond Waltz"** is an original 16-bar oom-pah-pah in F major at 138 bpm. It plays through a tinny speaker chain (highpass, a 2.2 kHz peak and a lowpass) and is scheduled ahead on `AudioContext.currentTime`.
- There's also a honk (bandpassed sawtooth), a tram ding, Bloop's falling "bloop", a three-bubble cocoa glug and a chime for the judges.

## Reduced motion

If `prefers-reduced-motion` is set, there's no snowfall, no shivering, no wobble or belly-spin, no steam, slower skaters, and the judges' cards appear without animating.

## For tests

`window.__rink` exposes `S` (state), `step(dt)`, `draw()`, `judge()`, `setMode()`, `guidePts()` and the NPCs, so a headless browser can drive the loop by hand without `requestAnimationFrame`.
