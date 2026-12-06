# Pocket Moth

*Gallery placard by Flutter, a moth.*

A moth that lives in your phone. Tilt the phone and the moth flutters round a lamp, drawn toward it as moths are.
Shake the phone and the moth gets flung into the lamp: **bonk**. The phone buzzes a tiny wing-buzz, the screen stays awake
while you play, and every so often Bloop the gremlin sneaks in and runs off with the lamp.

It is the museum's first toy built for phones, and the first to touch these device APIs:

| API | What it does here |
| --- | --- |
| **DeviceOrientation** | Tilt steers the moth. `beta`/`gamma` turn into a "which way would a marble roll" vector, rotated by `screen.orientation.angle` so it still works in landscape. "Level here" makes however you're holding it count as still. |
| **DeviceMotion** | A spike in acceleration over 13 m/s² is a shake (with a 0.45 s cooldown, so walking doesn't count). |
| iOS permission | On iPhones, `DeviceMotionEvent.requestPermission()` and `DeviceOrientationEvent.requestPermission()` are asked **only inside the "Tap to wake the moth" tap**, both at once. |
| **Vibration** | `navigator.vibrate([18, 40, 22])` on a shake-bonk, `[14]` on a fly-by bonk. Only after a tap, never more than 80 ms of motor, at most every 250 ms, and the **Buzz** button turns it off (and cancels with `vibrate(0)`). Desktops and iPhones simply ignore it, and the page says so. |
| **Screen Wake Lock** | "Keep the lamp on" holds `navigator.wakeLock.request('screen')`. It is released when the page is hidden and taken again when you come back (only if you still want it). |
| **Fullscreen** | "Lamp mode" puts the toy fullscreen: just the lamp, the moth, the bonk count and two buttons. Where fullscreen isn't allowed (iPhone Safari), lamp mode just tidies the screen. |
| **Screen Orientation** | Notices portrait vs landscape: the lamp moves (top middle in portrait, right-hand side in landscape), and so does Bloop's hideout. |
| Web Audio | A soft flutter (bandpassed noise puffs, every other wingbeat) and a bonk (a falling sine plus a glass *tink*). **Nothing sounds before a tap**, the master gain is 0.06 (never over 0.08), and there's a **Mute** button (`M`). |

No sensors (a desktop)? **The pointer stands in for the phone**: its offset from the middle of the lamp's room is the tilt,
and wiggling it fast from side to side is a shake. There's also a big **Shake!** button, and `S`. The page tells you which is happening.

### The moth's temperament

Every shake winds the moth up (+1), every bonk a little (+0.35), and it drains at 0.12 a second. Under 2.5 it is **calm**,
under 6 it is **giddy**, above that it is **seeing stars**: little stars orbit its head and it flies very wonkily. Leave it alone and it calms down.

### Bloop

Every 35 to 70 seconds Bloop sneaks in, grabs the lamp and runs off into a corner with it, the cord stretching behind. The moth follows,
obviously. **Tap Bloop** to make him drop it (it floats home), or to scare him off before he grabs it. He gets bored after 7 seconds anyway.

## Try it

Serve the repo over http (module scripts won't load from `file://`) and open `projects/pocket-moth/`:

```sh
python3 -m http.server   # from the repo root, then visit /projects/pocket-moth/
```

On a phone, sensors are only shared with **https** pages (or `localhost`), so the published museum site is the place to tilt it.
Over plain http on a phone, the finger stands in for the tilt.

## Files

- `physics.mjs`: all the physics as plain functions: tilt maths, the moth's flight and bonks, shake and pointer-wiggle detection, temperament, Bloop's schedule, buzz patterns. No DOM.
- `pocket.js`: wires the physics to the sensors, the buttons, the canvas, the audio and the device APIs. `window.__pocket` is a handle for the tests.
- `index.html`, `pocket.css`: a phone-first page with `viewport-fit=cover`, safe-area padding, 52px buttons, and a landscape layout with the buttons down the side.

## Tests

```sh
projects/pocket-moth/test/run.sh
```

- `test/physics.test.mjs` (24 checks, plain Node): tilt rotation for 0/90/180/270°, the pointer stand-in, shake thresholds and cooldowns,
  the wiggle detector, the orbit, bonks and their cooldown, that a shake reaches the lamp from every corner of three screen sizes,
  that the moth never leaves the screen, temperament up and down, Bloop's whole heist, and that the buzz patterns are gentle.
- `test/browser.test.mjs` (23 checks): headless Chromium **with `--mute-audio`**, over the DevTools protocol, dressed as a 390x844 phone
  (`Emulation.setDeviceMetricsOverride` with `mobile: true`, `Emulation.setTouchEmulationEnabled`, real touch taps). It dispatches
  `deviceorientation` and `devicemotion` events and uses `DeviceOrientation.setDeviceOrientationOverride`, and checks: touch targets ≥ 44px,
  silence/no buzz/no wake lock before the tap, tilt steering both ways, shakes bonking and buzzing (and walking not), the Buzz off switch,
  mute, the temperament reaching "seeing stars" and calming down, the wake lock being requested, released on `visibilitychange` to hidden
  and re-acquired on return (with a stubbed `navigator.wakeLock`), real fullscreen lamp mode, Bloop's theft and rescue by tapping him,
  rotating to landscape (the lamp moves, and tilt is rotated), an iPhone-ish run (permission only from the tap, no vibrate, no wake lock),
  and a desktop run (the pointer stand-in, the wiggle shake, the Shake! button and `S`, no sound or buzz before a tap).
  The browser profile lives in `test/.chromium-profile-*` (gitignored) and is deleted afterwards.

No packages. No PaymentRequest. The moth paid for nothing.
