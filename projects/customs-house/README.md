# His Mothship's Customs House

*Foreign gadgets arriving at the palace must declare themselves.* The Customs Officer,
Sir Bartholomew Wigglesworth III, is presiding.

A page about the browser's hardware and location features, with a strict privacy rule:
**nothing leaves the page.** It makes no fetches and stores nothing, no cookies, no storage of
any kind, and its own Content Security Policy (`connect-src 'none'`) forbids every connection.

## The desks

| Desk | Feature | What happens |
|---|---|---|
| The USB Desk | WebUSB, `navigator.usb.requestDevice({filters: []})` on click | The Officer reads the gadget's descriptors: vendor and product IDs in hex, maker, product name, USB and device version, class codes, configurations, interfaces and endpoints. The serial number is never copied, only "redacted for the visitor's privacy". Then a stamp: **Admitted**, **Quarantined** (suspiciously small: no endpoints; or unsigned papers) or **Refused** (protected classes; "His Mothship's keyboards are off limits"). Afterwards it calls `device.forget()`. It never calls `open()`, `claimInterface()` or any transfer. |
| The Bluetooth Desk | Web Bluetooth, `navigator.bluetooth.requestDevice({acceptAllDevices: true})` on click | The gadget's name is read and judged, and nothing else. The opaque device id is never copied and no GATT connection is made. Geese go to a separate Ministry; lamps are admitted with full honours. |
| The Royal Cartographer | The `<geolocation>` element (`HTMLGeolocationElement`, new and experimental in Chromium), or else a plain button calling `navigator.geolocation.getCurrentPosition` only on click | Works out, inside the page, how many leagues you are from the Porch Light (which by royal decree hangs over the Prime Meridian at Greenwich) and which way to fly. Coordinates are shown only to whole degrees, used once, and never kept. |
| The Royal Courier | WebTransport (feature detection only) | Explains that he needs an HTTP/3 server, which the museum does not have, so he never arrives. No connection is attempted. |
| The Herald's Audit | | Lists which of these features the browser has, and politely regrets the missing ones ("Regrettably absent"). Firefox and Safari lack most of them. |

## Viewing

Open `index.html` directly (it uses classic scripts, so `file://` works, and Chromium treats
`file://` as a secure context), or serve it:

    node projects/customs-house/serve.mjs        # http://127.0.0.1:7481/

The USB and Bluetooth desks need a Chromium-based browser. On Linux, Web Bluetooth is often
switched off unless a flag is set.

## Tests

    node projects/customs-house/test/verdicts.test.mjs   # 36 checks: the rulebook as plain functions
    node projects/customs-house/test/run.mjs             # 46 checks: the page, in headless chromium

`run.mjs` starts `/usr/bin/chromium --headless --mute-audio` and drives it over the DevTools
protocol using Node's built-in WebSocket, so nothing needs installing. **No real hardware is used.**
Fake `navigator.usb`, `navigator.bluetooth` and `navigator.geolocation` are injected before the
page loads. The fake devices carry `open`/`claimInterface`/`transfer*`/`gatt.connect` traps that
record a violation if anyone calls them, and the tests check that no one did.

The runs:

1. **A well-equipped browser:** the desks, stamps, redaction, hostile device names (shown as
   text, never parsed as HTML), a cancelled chooser, the Cartographer (via the native element if
   this Chromium has one), and the Promise itself: no requests except the page's own three files,
   empty storage, and a CSP that refuses even a fetch to the page's own origin.
2. **The other Cartographer:** the `<geolocation>` element is removed, so the plain button has to
   take over. If your Chromium has no native element, a pretend one is lent instead.
3. **file://** opens cleanly.
4. **A browser with no customs:** USB, Bluetooth, geolocation, the element and WebTransport are all
   removed before load. Every desk closes with an apology and the audit regrets all five.

The headless browser's profile goes in `test/.profile-*` (gitignored) and is deleted after each run.

## Files

- `index.html`: the Customs House, with its styles and the CSP.
- `customs.js`: the rulebook. Pure functions (`declareUsb`, `judgeUsb`, `declareBluetooth`,
  `judgeBluetooth`, `cartographerReport`, and others), loaded by the page and by Node.
- `main.js`: the desks. Device strings only ever go in via `textContent`.
- `serve.mjs`: a tiny static server bound to 127.0.0.1.
- `test/`: the two test suites above.

God save the lamp.
