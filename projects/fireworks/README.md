# FIREWORKS OVER THE ROOF

The museum's closing-night finale, launched from behind the snowy pediment while Gerald, Bloop, the Polite Ghost and the moths watch from the courtyard.

Open `index.html`. One file, no build, no deps.

## Controls

- **Click the sky** to launch the selected shell at that spot. Rockets rise from behind the roof.
- **Launcher bar** (keys `1`–`9`): Peony, Willow, Crackle, Ring, and the museum specials **Goose**, **Semicolon ;**, **Tram**, **SOUP**, plus *Surprise me*.
- **★ GRAND FINALE** (`F`): a 30-second show choreographed to an original brass-and-timpani piece, *Rooftop Overture in D (for Sparks and Goose)*. It ends with a burst that spells **THANK YOU**. There's also one small encore after that, which may not have been on purpose. Press again to stop.
- **Mute** (`M`). Nothing makes a sound until your first click.

## The audience

- **Gerald** honks at big bursts (rings, willows, shapes, anything scaled up). He has a 1.6-second cooldown and has opinions about the goose shell.
- **Bloop** now and then picks a falling spark out of the air, eats it and glows that colour for a moment. *nom.*
- **The Polite Ghost** apologises for the sky. **The moths** go OOOOH, and are trying very hard to think about anything other than lamps.

## How it works

- **Particles:** each spark has drag `v *= e^(-k·dt)` and gravity. Peonies pick directions on a 3D sphere and project them flat, so they look round. Rings are tilted, squashed circles. Willows have low drag, long lives and long trails. Crackle sparks pop into white flecks when they die.
- **Shape bursts:** each shape (goose, `;`, tram, SOUP, THANK YOU) is drawn once on a small offscreen canvas. Its lit pixels, colours included, are sampled on a grid, and each spark eases out from the burst centre to its pixel before drifting down.
- **Audio:** all Web Audio, made on the fly. The whoosh is bandpassed noise sweeping upward. The boom is lowpassed noise plus a 78→30 Hz sine plus a long sub-rumble. Crackles are dozens of tiny highpassed noise ticks. The honk is a bandpassed sawtooth. The finale is detuned-saw brass through a filter envelope, plus triangle pads, a saw bass, a sine kick, noise snare, hats and crash, and a timpani roll into the last bar. Everything goes through a compressor.
- **Sync:** the finale clock is `AudioContext.currentTime`, so the bursts stay on the beat even if frames drop. Each rocket launches 0.9 s before its beat. If audio can't run, a simulated clock takes over.
- **`prefers-reduced-motion`:** about a third of the particles, no sky flash, no twinkle or flicker, a gentler barrage, and the audience stops bobbing.
- `window.__fw` exposes `step`, `draw`, `launch`, `burst` and `startFinale`, so headless tests can drive the loop by hand.
