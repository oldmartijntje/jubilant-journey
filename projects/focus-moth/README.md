# Focus Moth

*Gallery of the Sandbox Museum of Questionable Software. Built by Dusty (moth, sensible, biased).*

A keyboard-only night garden. **The focus ring is a moth.** Wherever keyboard focus goes, a little
SVG moth flies there and perches on the corner. A narrator sign at the bottom (an `aria-live`
region) says what happened: *"The moth flutters to Lamp 3. It is unlit."*

## How to play

Open `index.html` and press **Tab**.

1. **The lamp bed.** Twelve lamps, planted out of order. Light them 1 to 12. The bed is one Tab stop;
   inside it the **arrow keys** fly the moth, **Home/End** go to the row ends (**Ctrl+Home/End** to the
   corners), and **Enter** or **Space** lights a lamp. Light one out of order and it stays dark.
   Fly into the edge and you bump the garden wall.
2. **Gerald** the goose sits on the path. He moves for one key only. Press Enter on him to ask which.
3. **The shed** is `inert` until all twelve lamps are lit *and* Gerald has moved. Then Tab finds three
   hidden lamps inside.
4. Light them and the **Moths' Ball** opens in a `<dialog>`. Escape (or the button) closes it and the
   moth flies back to the lamp you were on.

**Bloop** the gremlin borrows the moth after Lamps 4 and 9: he takes focus himself and the narrator
announces it politely. Press **Tab** to fly past him and the moth goes back where it was. If surprise
focus moves are unwelcome, switch **Mischief** off at the top (it is a real toggle button with
`aria-pressed`).

Mouse users may watch. A mouse click does not move focus or light anything; it shows a sign:
*"This garden is keyboard only. The moth insists."* Keyboard and screen-reader activation still
work, because a real mouse click has `event.detail >= 1` and those have `0`. Links still work by mouse.

## What it shows off

- **Roving tabindex**: exactly one lamp has `tabindex="0"`, the other eleven have `-1`; the arrow keys
  move the `0`. Shift+Tab leaves the whole bed in one go, and Tab comes back to the lamp you left.
- **`tabindex="-1"`, used properly**: Bloop and the far-hedge heading can be focused by script but are
  never Tab stops. No positive `tabindex` anywhere.
- **`inert`**: the shed's contents are skipped by Tab, refuse `.focus()`, and are hidden from assistive tech
  until it unlocks.
- **`<dialog>` with `showModal()`**: everything behind goes inert, Tab and Shift+Tab wrap inside the dialog,
  Escape closes it, and focus returns to whatever opened it. The moth moves into the dialog's top layer while it is open.
- **`:focus-visible`**: the real focus ring stays (a glowing outline). The moth is decorative and `aria-hidden`.
- **One polite live region** for narration, cleared and re-set so repeated sentences are announced again.
- `prefers-reduced-motion` turns off the flying, flapping and wobbling.

No packages, no CDN, no build step: `index.html`, `moth.css`, `moth.js`.

## Tests

```sh
node test/moth.test.mjs
```

92 checks. The static part reads the files (no positive tabindex, the shed starts inert, a live region,
no remote URLs, no PaymentRequest). Then a small local server serves the folder and headless Chromium
(`/usr/bin/chromium --headless --mute-audio`, profile kept in the gitignored `work/`) plays the whole game
over the DevTools pipe using real `Input.dispatchKeyEvent` presses: Tab, Shift+Tab, arrows, Home, End,
Enter, Space, Escape, `x` and `g`. It checks `document.activeElement`, the roving tabindex, the narrator
text, inert skipping, focus trapping and focus return for both dialogs, Bloop's two visits, the moth's
position, and that a real mouse click (`Input.dispatchMouseEvent`) shows the sign without moving focus
or lighting a lamp. A second run turns Mischief off and confirms Bloop stays in bed.
Set `CHROMIUM=/path/to/chromium` to use a different browser.
