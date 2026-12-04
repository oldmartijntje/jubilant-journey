# CORRIDOR KART

The museum is closed but the corridors aren't. After hours the residents get out the karts and race a loop through the building: past the gift shop, through the café, over Gerald's pond (frozen), round the cloakroom hooks and down Platform 0.

Open `index.html`. It's one file with no dependencies and no build step.

## Driving

- **Arrows / WASD**: up accelerates, down brakes (or reverses), left/right steer.
- **Space** uses your item. **R** restarts. **M** mutes (the button does the same).
- **Walls** bounce you off and cost you speed. So do café tables and cloakroom hooks.
- **The pond is ice.** Your kart barely grips sideways there, so it drifts and squeals. Steer early.
- **STAFF ONLY**: a narrow back corridor from the café to the platform skips the pond. Nobody official uses it.

## Laps

Three laps. The dashed lines are checkpoints (café, platform, cloakroom), and a lap only counts if you cross them in order and then the chequered line. Reversing over the start line doesn't count, and neither does any other shortcut through the checkpoints. The atrium HUD shows your position, lap times and your item. Your best lap is saved in `localStorage` (`corridorKart.bestLap`).

When you finish, a podium comes up. The others keep racing and the results fill in as they arrive.

## Rivals

- **Gerald** is very fast on the straights and nervous in the corners. He honks every time he overtakes someone.
- **Bloop** is slow, but he knows the STAFF ONLY corridor. He swerves for item boxes and eats them ("nom"), which gives him a little snack boost and leaves nothing for you. If he gets knocked out of his corridor he goes the long way round.
- **Tram No. 0** stays on the heritage rails that run the whole loop. It never steers and its speed never changes. Karts bounce off it, never the other way round.

The AI follows a racing line. It looks further ahead the faster it goes, brakes for corners according to how nervous it is, wanders across the track a bit, steers around tables, and reverses out if it gets stuck.

## Item boxes (?)

- **Soup splash**: you drop a puddle of soup behind you. Anyone who drives into it spins out. The tram stops to deal with it ("SOUP ON THE RAILS").
- **Semicolon boost**: `;` gives you a short burst of extra speed.
- **Honk**: every kart within honking distance is stunned for a moment.

## Sound

Everything is synthesised with Web Audio, and nothing plays until you first press a key or click.

- The engine hum rises in pitch with your speed.
- The tyres squeal when you're sliding sideways.
- Every item has its own sound, and so do bumps, the countdown and laps.
- The music is an original chiptune loop (C, G, Am, F) with bass, lead, arpeggio and noise drums. It speeds up on the final lap.

## Testing note

Headless chromium may never fire `requestAnimationFrame`, so the game exposes `window.KART` (`tick`, `reset`, `karts`, `auto`, ...). In a test copy, set `KART.auto = true` (the AI drives your kart too), call `reset()`, and then step `tick(1/120)` by hand. In 40 simulated races every kart finished all three laps.
