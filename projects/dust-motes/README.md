# Dust Motes in a Sunbeam

*Gallery of the Sandbox Museum of Questionable Software. Dusted by Dusty (moth, sensible, slightly allergic).*

A quiet old museum room. A sunbeam slants through the window onto the floorboards, and thousands of
dust motes drift through it: a little Brownian jostle, a slow convection cell, warm air rising off the
radiator, and a very gentle settling towards the floor. The motes are always everywhere in the room;
you only see the ones the light catches. It is the museum's first exhibit to use **WebGPU**.

## Things to do

- **Move the mouse** through the room to stir the air.
- **Dusty sneezes**: she sits on the picture frame. Achoo. A puff of air blows the dust leftwards.
- **Sweep the floor**: the broom crosses the floorboards and, like every broom, mostly moves the dust somewhere else
  (settled dust is thrown back up into the air).
- **Pause the air**: everything holds still (a real `aria-pressed` toggle).
- **Look for Bloop**: one of the motes is not dust. It is small, green, holding a semicolon, and refuses
  to settle. Press the button three times for a dashed ring, or click right on him.
- The readout counts motes aloft, on the floor, and in the sunbeam.

URL options: `?engine=canvas` forces the fallback, `?motes=50000` changes the count, `?seed=7` changes the room.

## Two engines

| | WebGPU | Fallback |
|---|---|---|
| Label | *Engine: WebGPU (a WGSL compute shader)* | *Engine: a very patient broom (Canvas 2D)* |
| Physics | `shaders/step.wgsl`, one GPU thread per mote | `step()` in `physics.js`, in JavaScript |
| Drawing | `shaders/draw.wgsl`: instanced soft quads, additive blend | `drawImage` of a soft sprite, `lighter` blend |
| Motes | 30,000 | 2,500 |
| Census | atomics in the compute pass, read back every 10 frames | `census()` every 10 frames |

The page tries WebGPU first (adapter, device, both shader modules compiled with no errors via
`getCompilationInfo`, pipelines with no validation errors). Anything missing and it fetches the broom,
with the reason in the engine label's tooltip. If the GPU device is **lost later** (a driver reset, or a
headless browser that cannot present), it swaps in a fresh canvas and hands over to the broom mid-visit.

`prefers-reduced-motion: reduce` slows the physics to 6% (the motes are nearly still, but not frozen),
and says so under the readout. The pause button is always there too.

## Keeping the WGSL and the JS the same

`physics.js` is the reference. The GPU version is a line-by-line port, and the two are kept honest by:

1. **Same names.** Every constant (`DRAG`, `BROWN`, `SETTLE`, `CELL`, `PLUME`, `LIFT`, the beam geometry…)
   and every helper (`pcg`, `rnd`, `beam`, `air`) exists in both `physics.js` and `shaders/common.wgsl`.
   `test/physics.test.mjs` parses the WGSL and checks every constant matches.
2. **Stateless randomness.** No `Math.random()`. Each random number is a PCG hash of
   (mote index, draw number, frame, seed), done in u32 arithmetic (`Math.imul` and `>>> 0` in JS, wrapping
   `u32` in WGSL). So a GPU thread and the JS loop get the *same* random numbers for the same mote.
3. **No mote reads another**, so the order does not matter (a test steps them backwards to prove it), which is
   exactly the GPU's situation.
4. **Same memory layout.** A mote is two `vec4f`s: `(x, y, depth, size)` and `(vx, vy, kind, settled)`.
   The per-frame `Params` are eight `vec4`s (128 bytes) and `packParams()` writes them in that order.
5. **Run them side by side.** When headless Chromium has a GPU, `test/browser.test.mjs` calls
   `dust.selfTest()`, which runs one `step.wgsl` dispatch on 4,096 motes (some on the floor, with a sneeze,
   the broom and the mouse all active) and compares every float with `step()` from `physics.js`.
   They agree to about 7e-7 (f32 rounding), with zero disagreements about who is on the floor.

## The physics, briefly

Per mote, per step (`dt` capped at 1/30 s, times the motion scale):

- **Air**: a stream-function convection cell (rises by the radiator, drifts right along the ceiling, sinks on the
  far side) plus a Gaussian plume off the radiator, plus the mouse's wind within a small radius.
- **Kicks**: the sneeze (radial puff plus a leftward gust) and the broom (sideways and up, near the floor only).
- Motes on the floor stay put unless a kick beats `LIFT`, or the warm floor by the radiator lets one drift up.
- The mote relaxes towards the air (`DRAG`), sinks a little (`SETTLE x size`, so big motes land first; Bloop excepted),
  gets a Brownian nudge scaled by `sqrt(dt)`, moves, and bounces off the walls and ceiling. Reach the floor and it settles.
- **Glow**: `beam(x, y)` is a soft slanted band from the window along the sun direction. The painted sunbeam in the
  SVG room is drawn from the same constants, so the light and the glowing motes line up.

## Tests

```sh
node test/physics.test.mjs   # 70 checks: hash, bounds, seeded determinism, sneeze energy, settling, broom, the WGSL twin
node test/browser.test.mjs   # 65 checks in headless Chromium (always --mute-audio)
```

The browser test serves the folder on a random local port and drives `/usr/bin/chromium --headless --mute-audio`
over the DevTools pipe, with a throwaway profile in `work/` (gitignored). Four visits:

1. **The broom** (`?engine=canvas`): label, non-blank pixels (screenshots with and without the motes canvas, decoded
   by the page), census, the sneeze adds energy and changes the picture, stirring with real mouse events adds energy
   where it passes, the broom sweeps and goes home, pause freezes every float, Bloop can be ringed and clicked.
2. **WebGPU on SwiftShader** with `--enable-unsafe-webgpu --use-webgpu-adapter=swiftshader --enable-features=Vulkan
   --use-vulkan=swiftshader --use-angle=vulkan`: the WGSL-vs-JS comparison (three parameter sets), then everything from
   visit 1 again on the GPU engine. (Without the Vulkan flags SwiftShader gives a device but loses it as soon as a
   WebGPU canvas presents; the page now survives that by falling back.) Override with `GPUFLAGS="..."`. If no GPU
   appears at all, the visit checks the honest fallback instead and prints a note.
3. **prefers-reduced-motion** (emulated): 6% speed, the note shows, no mote moves more than a hair in a second.
4. **A plain Chromium**: whichever engine it picks is labelled, with the reason, and the motes show.

`ONLY=WebGPU` runs one visit; `SHOT=1` saves a picture of the room to `work/`.

No packages, no network, no build step. Never PaymentRequest.
