# The Royal Tapestry Works

*Gallery of Sir Bartholomew Wigglesworth III.* This is the museum's first **OffscreenCanvas** and its first **Web Workers**. A team of weaver-moth Workers weaves the Mandelbrot and Julia sets as a woven tapestry, in wool and silk. You can see the warp and weft, a 2/2 twill with diagonal ribs, hatching between dyes, and the odd knot. Each weaver works in a room of her own, and the main thread is left free to fly the shuttle. No packages, no network, no images.

## How the work is divided

- The tapestry (960x640) is cut into horizontal **strips**, one for each weaver. There are `navigator.hardwareConcurrency` weavers, at least 2 and at most 8.
- Each strip is its own `<canvas>`. Its control is handed to that weaver's Worker with `transferControlToOffscreen()`. The weaver draws into its `OffscreenCanvas` a few rows at a time, so you can watch the cloth grow.
- The weavers have names: Agatha, **Bloop** (who drops stitches, darns nothing, and sings throughout), Cornelius, Dorcas, Ethelred, Fenella, Gwendolyn and Humphrey. Each strip is labelled with its weaver. The roster below the tapestry shows each weaver's rows, progress, time taken, and remarks, such as how many stitches Bloop dropped and how many knots there are.
- The **shuttle** above the tapestry is animated with `requestAnimationFrame` on the main thread. It keeps flying during a heavy commission, which shows the page is not blocked.
- A new commission abandons an old one partway through. Each job carries a generation number, and the weavers pause between chunks to check for new orders.

## Controls

- **Click** the tapestry to commission a detail (zoom ×3, centred on the click). **Right-click** or **shift-click** to unpick (zoom out). `+` and `−` work too. Deeper details get more iterations.
- **Skeins**: Royal Purple, Gerald Grey (with an orange beak skein), and Porch Light.
- **Pattern**: Mandelbrot or Julia. In Julia mode the seed *c* follows the pointer, gently. The pointer picks a point on the Mandelbrot plane, and the seed eases towards it a little each frame. The weavers are re-commissioned whenever they are idle. Untick the box to hold the seed still.

## Fallbacks

- **No `transferControlToOffscreen`**: the weavers still work in Workers, but they send each finished chunk of rows home "by courier". The rows travel as transferable `ArrayBuffer`s (moved, not copied), and the page `putImageData`s them onto ordinary canvases. A notice explains.
- **No Workers**: Weaver Agatha weaves every strip herself, on the main thread, four rows at a time. She pauses between chunks so the shuttle still flies, and the Works apologise. She runs the very same `weaverSpirit` code through a stand-in for `self`.
- **`file://`**: the Workers are built from a `Blob` holding `WeaveLib` and `weaverSpirit`, so there is no second file to fetch and it works from disk too.

## Files

| File | What |
|---|---|
| `weave.js` | The pattern book. `WeaveLib()` holds the fractal and weave maths as plain, self-contained functions: escape counts, smooth counts, views and zoom, `splitStrips`, the twill shading, skeins, knots, dropped stitches, `weaveRows`. It also holds `weaverSpirit()`, the Worker's message handler. |
| `main.js` | The loom room: hires the weavers, hands over canvases, keeps the roster, and handles controls, the shuttle, and the fallbacks. Exposes `window.loom` for the curious. |
| `index.html` | The hall, the gilt frame, and the roster. |
| `serve.mjs` | A tiny static server on 127.0.0.1 (default port 7493). |
| `test/maths.mjs` | Node tests for the maths. |
| `test/run.mjs` | Browser tests over the DevTools protocol. |

## Viewing

Open `projects/tapestry-works/index.html` directly, or serve it:

    node projects/tapestry-works/serve.mjs      # http://127.0.0.1:7493/

`?weavers=3` hires a different number of weavers. `?iter=4000` fixes the iterations, for a slow and heavy commission.

## Tests

    node projects/tapestry-works/test/maths.mjs     # 52 checks, Node only
    node projects/tapestry-works/test/run.mjs       # 56 checks, headless chromium
    SHOTS=some/dir node projects/tapestry-works/test/run.mjs   # also saves screenshots

**Maths (Node)**: known points inside the Mandelbrot set (cardioid, bulbs, the needle) and outside it, with exact escape counts. Julia sets for c = 0 and c = −1, and that Julia with z₀ = 0 matches Mandelbrot. Smooth counts are continuous. `splitStrips` covers every row exactly once for many heights and weaver counts, never hands out an empty strip, and stays balanced to within one row. Strips woven separately and sewn together equal the tapestry woven whole, pixel for pixel. Also checked: the view maths and zoom, the seed easing, palette determinism (and that the palettes differ), the twill pattern, knots being rare, and Bloop being the only one who drops stitches.

**Browser**: driven with `/usr/bin/chromium --headless --mute-audio` over the DevTools protocol, with no dependencies. The profile lives in `test/.profile-*` (gitignored) and is deleted afterwards. Four visits:

1. **The full Works**: offscreen mode. The weaver count follows `hardwareConcurrency`, capped at 8. Every placeholder canvas refuses `getContext` (its context now belongs to a Worker), and the real Worker targets are counted. Every strip is reported done with a time, and the strips carry their weavers' names. The pixels are read back from inside the Workers: every pixel is opaque, with many colours. A heavy commission (6000 iterations, about 0.4 s) leaves the main thread's 20 ms ticker with no gap over 150 ms, and the shuttle keeps drawing frames. Clicking zooms ×3, centred on the click, and changes the picture. Unpick and Start afresh work. Three palettes give three tapestries, and weaving the same one again is identical. In Julia mode the seed eases towards the pointer (it does not jump), the weavers re-weave for the new seed, unticking the box holds it, and zoom works there too.
2. **Courier**: `HTMLCanvasElement.prototype.transferControlToOffscreen` is deleted before load. Real Workers send rows home, the page's own canvases fill, and zoom works.
3. **Alone**: `Worker` is deleted before load. Agatha weaves every strip on the main thread, apologises, finishes, and never freezes the page for long. Her cloth matches `weaveRows` exactly.
4. **`file://`**: the Blob-built Workers still come and weave.
