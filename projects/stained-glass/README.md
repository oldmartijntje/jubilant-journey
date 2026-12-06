# The Royal Stained-Glass Window

*Gallery of Sir Bartholomew Wigglesworth III.* This is the museum's first WebGL. A full-screen quad is drawn and a GLSL fragment shader glazes a cathedral window onto it, one pixel at a time. No images, no packages, no network.

The window shows **His Mothship in Glory**, crowned, under a halo that is really a lamp. Around him are roundels of museum lore:

| Roundel | Where | Legend (short) |
|---|---|---|
| His Mothship in Glory | centre | the halo is the porch lamp, which "would do nicely" |
| Bloop Eateth the Semicolon | upper left | the code still ran; the semicolon was not optional |
| The Three Moths | upper right | Dusty, Flutter and Sir Bartholomew (in the hat) |
| The Porch Light | the point of the arch | when it is lit, start wrapping up; it shines at night by itself |
| Gerald Honketh | lower left | three red arcs of honk |
| Mayor Mittens Banneth Soup | lower right | the ordinance needs no reason |

The roundels sit in Voronoi quarries of pale cobalt, verdigris, amber and the odd ruby. All the glass has lead cames, uneven thickness, a fine grain and the odd seed bubble.

**The light follows your real local time.** Dawn comes in gold through the east (left) and noon is white and high. Dusk is rose through the west (right). At night the window is lit by candles from inside: dim and blue, with warm light rising from below. Only the lamp halo and the porch light shine by themselves. Use the slider to scrub the hour. "Follow the real sun" puts the clock back in charge (`?hour=18.5` in the URL also sets the hour).

**Click a roundel** to read its legend. The chosen roundel's gilt border lights up. The hit-testing is done in JavaScript (`glass.js`) using the same geometry as the shader, number for number. Keyboard users can open the same legends from the panel list in the corner. Escape closes a legend.

**`prefers-reduced-motion`**: the drifting sunbeams and the candle flicker stop (`u_motion = 0`), and the window only redraws when the hour changes.

**The glazier regrets**: if there is no WebGL, or the shader fails to compile or link, the window is painted in Canvas 2D instead. It uses the same arch and roundels, a diamond lattice, and a sign for each panel, and it still keeps the hours. A notice says so, and the glazier's log (in the corner) says why.

## Files

| File | What |
|---|---|
| `shaders/window.vert` | the vertex shader (a quad, nothing more) |
| `shaders/window.frag` | the fragment shader: geometry, Voronoi, the six figures in signed distance functions, the light of the day |
| `build.mjs` | the tiny build step: inlines both shaders into `shaders.js` so the page works from `file://` too |
| `shaders.js` | generated; do not edit (the tests fail if it is stale) |
| `glass.js` | the same geometry and light in JavaScript, plus the legends |
| `main.js` | WebGL setup, uniforms (`u_resolution`, `u_time`, `u_hour`, `u_motion`, `u_selected`, `u_debug`), the Canvas 2D fallback, the controls |
| `serve.mjs` | a tiny static server on 127.0.0.1 |

After editing a shader, run `node projects/stained-glass/build.mjs`. To check whether `shaders.js` is stale, add `--check`.

## Viewing

Open `projects/stained-glass/index.html` directly, or serve it:

    node projects/stained-glass/serve.mjs      # http://127.0.0.1:7491/

## Tests

    node projects/stained-glass/test/run.mjs
    SHOTS=some/dir node projects/stained-glass/test/run.mjs   # also saves dawn/noon/dusk/night screenshots

The tests drive headless `/usr/bin/chromium --headless --mute-audio` over the DevTools protocol, with no dependencies. The browser profile lives in `test/.profile-*` (gitignored) and is deleted afterwards. There are 54 checks:

- `shaders.js` is freshly built from the `.vert` and `.frag` files.
- In a browser with software WebGL (`--use-angle=swiftshader --enable-unsafe-swiftshader`), both shaders compile and the program links. Each info log is printed.
- **Geometry agreement**: in `u_debug` mode the shader paints each pixel's region code (stone, quarry, or panel 0 to 5). The tests compare a 70x70 grid of those codes with `glass.js`, at 1x and at 2x pixel density, and find 0 mismatches.
- **Pixels at known points** at dawn, noon, dusk and night: noon is more than 2.5x brighter than night, night is blue, dawn is golder than dusk, dusk is rosier than noon, and the porch light and lamp halo still shine at night.
- The slider and the follow-the-sun button work.
- Clicking each roundel (and a gilt border, and a plain quarry) shows the right legend. The chosen border glows. The panel list and Escape work.
- With motion allowed, the candles flicker. Under `prefers-reduced-motion`, two reads 0.9 s apart are identical.
- The page works from `file://` and fits a narrow phone screen without sideways scrolling.
- In a browser started with `--disable-webgl --disable-webgl2 --disable-3d-apis`, the Canvas 2D window and "The glazier regrets" appear. The hours still change the light, clicking still reads a legend, and there are no console errors.
