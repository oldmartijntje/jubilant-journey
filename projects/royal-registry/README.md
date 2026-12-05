# The Royal Registry of Components

**A PALACE MADE ENTIRELY OF WEB COMPONENTS. KEPT BY SIR BARTHOLOMEW WIGGLESWORTH III, REGISTRAR.**

One page, no dependencies, no build step, no frameworks. Every member of palace staff is a Custom Element, and every modern feature used is feature-detected. Where a browser falls short, a polite note explains it.

## VIEWING

ES modules will not load over `file://`, so the palace comes with its own small gatehouse:

```sh
node projects/royal-registry/serve.mjs        # http://127.0.0.1:7480/  (pass a port to change it)
```

Opened straight from disk (as the museum floor plan might do), the page still shows its Declarative Shadow DOM seals and a note explaining that the rest of the staff stayed home.

## THE STAFF AND THE ROOMS

| room | feature | what happens |
|---|---|---|
| Header, The Great Seals | **Declarative Shadow DOM** (`<template shadowrootmode="open">`) | `<royal-seal>` paints, styled and round, before any script runs. When JS does arrive, the element keeps the parser's shadow root. A third seal has no template and builds its own shadow root, for comparison. |
| The Decree Office | **ElementInternals**, form-associated, **`:state()`** | `<signet-ring name="seal" required>` joins a real `<form>`: `setFormValue`, `setValidity` ("A seal must be pressed."), `formResetCallback`, `formDisabledCallback`, and the custom states `pressed`, `empty` and `disabled`, styled with `:host(:state(pressed))`. |
| The Court Censor | **Sanitizer API** (`setHTML` with an allow-list, using `new Sanitizer()` where it exists) | Petitions lose their `<script>`, `onclick`, `<img onerror>` and the rest before `<court-herald>` reads them aloud. If the API is missing, the petition is shown verbatim through `textContent`. Petitions **never** touch `innerHTML`. An inert `DOMParser` audit lists what was struck out. |
| beside the petition box | Custom Element + `input` events | `<bloop-gremlin for="petition">` eats every semicolon typed near him and keeps count. If he sees kale, he refuses to eat anything. |
| The Order of Precedence | **`<template>` cloning + `element.before()`** | Guests arrive and cut in ahead of the first person they outrank. Sir Bartholomew (self-appointed Archduke) goes to the front. Bloop walks straight to the front anyway, eats the Duke's place card and so claims rank 0. |
| The Rival Courts | **Scoped Custom Element Registries** | Each court is a shadow root with its own `new CustomElementRegistry()`, and each defines its own `<court-herald>`: the same tag name with two different classes. Where scoped registries are missing, both courts share the Palace herald and a note explains why. |
| The Palace Rooms | **Navigation API + URLPattern** | `#/throne-room`, `#/kitchens/:dish`, `#/gallery`. The fallbacks are `hashchange` and a regex. |
| The Antechamber | **`<script type="speculationrules">`** | `antechamber.html` is prerendered in advance. On arrival it reports whether it was ready for you, using `activationStart`. |

## FILES

- `index.html`: the palace, including the declarative shadow roots and the speculation rules
- `elements.mjs`: `<royal-seal>`, `<court-herald>`, `<bloop-gremlin>`, `<signet-ring>`
- `courts.mjs`: the rival courts and their scoped registries
- `censor.mjs`: the Court Censor (setHTML, with textContent as the fallback)
- `precedence.mjs`: the queue
- `rooms.mjs`: rooms, URLPattern and Navigation API
- `main.mjs`: wiring, plus the Herald's Audit of your browser
- `antechamber.html`: the room that is prepared in advance
- `serve.mjs`: a static server that serves only this folder, on 127.0.0.1 only
- `test/run.mjs`: the Royal Inspection

## TESTS

```sh
node projects/royal-registry/test/run.mjs
```

This drives `/usr/bin/chromium --headless --mute-audio` over the DevTools protocol, using Node's built-in WebSocket and nothing installed. It runs 57 checks in ten parts:
1. With scripts disabled, the declarative seals have shadow roots and are painted.
2. Every element upgrades, and the audit runs.
3. The form is invalid until the ring is pressed. After pressing, `FormData` has `seal=moth`, `:state(pressed)` matches, and reset clears it.
4. The Censor removes scripts, handlers and `<img onerror>`, keeps `<b>` and `<em>`, and nothing executes. The textContent fallback is also checked.
5. Bloop eats semicolons and refuses kale.
6. After five arrivals the queue is in the exact (scandalous) order.
7. The rival courts each have their own herald class under the same tag.
8. Rooms route correctly, `:dish` is decoded, and the antechamber reports on itself.
9. Over `file://`, a polite note appears and the console stays clean.
10. **An elderly browser**: scoped registries, Sanitizer, URLPattern and Navigation are removed before load. Every fallback is checked and every regret is shown.

Set `CHROMIUM=/path/to/chrome` to use another browser. The test creates a temporary profile inside `test/` and deletes it afterwards.
