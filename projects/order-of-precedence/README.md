# The Order of Precedence

*Gallery CXXXI, kept by Sir Bartholomew Wigglesworth III, who does not cut. He is cut* for.

A processional queue into the Great Hall. Guests line up by rank (the Patron first, Bloop last) and keep cutting in:
Gerald most of all. A herald announces every move, and you may raise an **Objection!**

## View it

Open `index.html` in a browser (file:// works). Press **Let chaos ensue**, admit guests, invite latecomers,
object, or let the Lord Chamberlain restore precedence. `?seed=7` (any number) gives a different, repeatable scandal.

Keyboard: Tab into the queue, arrows / Home / End walk it, **Alt+Up** makes the focused guest cut in,
**Alt+Down** makes them step back, **Enter** opens their dossier.

## The toys

- `<template>` stamps every guest and latecomer.
- `before()` = cutting in, `after()` = stepping back or being sent to the back, `replaceWith()` = swapping places (via a placeholder comment).
- Roving `tabindex` makes the queue a single Tab stop.
- Invoker commands: `command="show-modal"` opens the Objection! `<dialog>`, `command="close" value="sustained"` delivers the ruling,
  `toggle-popover` / `hide-popover` drive the dossiers and rules, and custom `--chaos`, `--admit`, `--arrive`, `--restore`, `--reset` arrive at the queue as `command` events.
- Popover API: dossiers (anchored to their buttons) and the rules are `popover`; the herald's banner is `popover="manual"`.
- A `role="log"` live region carries the herald's words. Bloop eats every semicolon in lines about Bloop.
- Fallbacks: without invoker commands the buttons are wired by script; without popovers a class toggles them; without `showModal()` the dialog just opens.

Files: `index.html`, `precedence.css`, `precedence-core.js` (the rules, seeded chaos, also loadable in node), `precedence.js` (the hall).
No packages, no CDNs, no build.

## Tests

    node projects/order-of-precedence/test/core.test.mjs    # the rules, in node (45 checks)
    node projects/order-of-precedence/test/hall.test.mjs    # headless chromium --mute-audio over DevTools (75 checks)
    SHOTS=1 node projects/order-of-precedence/test/hall.test.mjs   # also saves screenshots to test/.shots/

The chromium test drives real mouse and key events. It checks that the DOM queue matches the seeded rules after every move, the herald's exact words,
the Objection! dialog (sustained and overruled), roving-tabindex walking and Alt+arrow queue-jumping, dossiers, latecomers, the Chamberlain's restoration,
the Great Hall tally, a second seed, the scripted fallback with invoker commands deleted, a 390 px screen, and that there are no console errors.
Set `CHROMIUM=/path` to use another browser binary.
