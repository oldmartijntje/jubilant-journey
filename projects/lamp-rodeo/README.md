# The Lamp Rodeo (Gallery CXXXIII)

*Flutter finally gets to ride a lamp.*

A bucking standard lamp (with angry eyebrows on its shade) tries to throw a moth in a tiny cowboy hat.
Lean against the tilt, flap when it spins, and stay on as long as you can. The bucks get stronger every second.
An announcer calls the ride, a crowd of tiny moths cheers, and the best five rides go on the Arena Records board.

## Ride it

Open `index.html` (file:// works). No sound plays until you click.

- **Mouse (Pointer Lock API):** click the arena and the pointer locks. `movementX` leans, a click flaps,
  <kbd>Esc</kbd> lets go of the reins (the ride pauses; `pointerlockchange`). If the lock is refused
  (`pointerlockerror` or a rejected promise), the announcer suggests the keyboard and the ride goes on.
- **Gamepad API:** `gamepadconnected`, `navigator.getGamepads()` polled every frame. Left stick (with a deadzone)
  or d-pad leans, A flaps and starts, Start pauses. Bucks and throws rumble through `vibrationActuator.playEffect('dual-rumble')`,
  guarded for pads without a motor (or with a motor that throws).
- **Keys:** ←/→ or A/D lean, Space/W/↑ flap, Enter rides, P/Esc pause.
- `?seed=42` rides the same lamp again: every ride is seeded and deterministic.

## Files

- `rodeo-physics.js`: the pure part, also `require()`-able from node. The moth is an inverted pendulum on a
  fixed 1/60 s step; bucks come from a seeded mulberry32 RNG. Also the input helpers (deadzone, pointer lean,
  mixing), the scoreboard (`parseBoard`/`addScore`, survives corrupt localStorage), grades and announcer lines.
- `app.js`: canvas drawing, the inputs, WebAudio (all synthesised: "whoa", BONK with a glassy ting, the base
  thumping, wing flaps, the tiny-moth crowd, and a mains buzz from the bulb that follows the lamp's mood).
- `index.html`, `rodeo.css`. No dependencies, no build.

## Tests

    node projects/lamp-rodeo/test/rodeo.test.mjs
    NO_BROWSER=1 node projects/lamp-rodeo/test/rodeo.test.mjs   # only the physics
    SHOTS=1 node projects/lamp-rodeo/test/rodeo.test.mjs        # also saves test/.shots/*.png

Part I checks the physics in node: determinism, doing nothing throws you in under 4 s, a steady rider lasts 3x
longer, flapping helps, leaning the wrong way hurts, a keyboard rider with 0.2 s reflexes can make 8 seconds,
nobody rides forever, plus inputs, scoreboard and announcer. Part II drives `/usr/bin/chromium --headless --mute-audio`
over DevTools with a **fake gamepad** (stubbed `navigator.getGamepads`, a recording rumble motor) and a **fake pointer
lock** (stubbed `requestPointerLock`/`pointerLockElement`/`exitPointerLock`, with an "ok" and a "refused" mode).
It rides with keys, with a mouse autopilot that steers only through `movementX`, and with the pad; checks that no
AudioContext exists before the first click, that Esc pauses, that rumble is guarded, and that the records survive a reload.
