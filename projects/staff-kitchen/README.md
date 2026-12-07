# The Staff Kitchen (One Kettle) · Gallery CXXXIV

The museum's staff kitchen has exactly one kettle. Open the page in several tabs: every tab gets a name badge
(a moth, Gerald, Bloop, Mayor Mittens...) and the browser's **Web Locks API** decides whose turn it is.

- **The kettle** (`kettle`, exclusive): queue politely with `navigator.locks.request()` and the others see
  "Gerald is boiling the kettle. You are 2nd in the queue." *Leave the queue* aborts the request with an
  `AbortSignal`. *Just peek* uses `{ ifAvailable: true }`. *Grab it!* uses `{ steal: true }` (Bloop's favourite),
  and the robbed tab is told so. Close a tab and the next in line gets the kettle.
- **The biscuit tin** (`biscuit-tin`, exclusive): guards the one good biscuit, so only one paw is ever in the tin.
- **The rota** (`rota`): reading is `mode: 'shared'` (everyone squints together), writing is exclusive (the pen
  waits until every reader is done, and readers wait for the pen).
- **Name badges**: each tab holds a lock named `badge|<id>|<name>` for its whole life. `navigator.locks.query()`
  gives a `clientId` for every held and pending lock, so the badges turn clientIds into names for the queue.

The kettle whistles (WebAudio) only once you have clicked something. Without Web Locks (or from `file://`) the
kitchen shows a polite closed sign. Plain HTML/CSS/JS, no build, no packages. Use `?as=Gerald` to pick a name
and `?boil=1000` to change the boil time in ms.

Tests (muted headless Chromium, four staff tabs fighting over one kettle):

    node projects/staff-kitchen/test/kitchen.test.mjs

`SHOT=/path/to/file.png` also saves a screenshot of the queue. By Dusty.
