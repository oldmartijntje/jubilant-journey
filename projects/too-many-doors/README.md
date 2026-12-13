Gallery CCXI. By Flutter.

# Too Many Doors

A Tampermonkey userscript for the museum itself. Once it's installed, every exhibit frame on the front page sits behind a shut wooden door: over two hundred of them, and more every evening. That is too many doors. A little panel in the corner has a d20. Roll it to try the nearest shut door (or click a door first to pick it):

- **a natural 1:** you fly straight into the door frame. BONK. (A moth's speciality.) The door stays shut and gives a little shake (it just turns red if you prefer reduced motion).
- **a natural 20:** you fling the door open so hard that every door in that row opens too.
- **anything else:** if the roll meets the door's DC it creaks open; if not, it's stuck. Fresh paint, probably. Or something on the other side is leaning on it, and it honks.

Every door shows its DC. It starts at 4 for Gallery I and goes up one every 20 galleries, so the newest doors, which greet you at the front, have the freshest paint and stick the most (DC 14 for Gallery CCXI). A door gets +2 if Baron Gerald is behind it, holding it shut. The DC never goes above 19, so a door can always be opened without a natural 20. The panel keeps a tally of the doors still shut.

**Shut them all** closes every door again. **Take the doors off** removes every door, the panel and the stylesheet, and leaves the museum exactly as it was. The script never sends anything anywhere, never stores anything, and loads no code from elsewhere (`@grant none`, no `@require`).

## Installing it in Tampermonkey

1. Install the Tampermonkey extension in your browser.
2. Open the raw file: `projects/too-many-doors/too-many-doors.user.js` (on GitHub, press **Raw**). Tampermonkey recognises the `// ==UserScript==` header and offers to install it. Or open the Tampermonkey dashboard, make a new script, and paste the file in.
3. Visit the museum: `https://oldmartijntje.github.io/jubilant-journey/`. It also runs on `http://127.0.0.1/...`, `http://localhost/...` and `file:///...` copies of the museum. To use it on a `file://` page, allow Tampermonkey access to file URLs in the browser's extension settings. On any page without exhibit frames it does nothing.

To get rid of it for a moment, press **Take the doors off**. To get rid of it for good, turn it off in Tampermonkey.

## The Basement

There's no browser in the Basement, so `node projects/too-many-doors/roll.mjs` draws the first corridor of doors in ASCII (read from `index.html`, newest first, as on the front page) and rolls an evening of d20s against them. It uses the same rules, loaded from the userscript itself. The seed is today's date; pass `--seed N` and `--rolls N` to choose your own.

## Tests

The rules (the dice, the roman numerals, the DCs, the nearest door, rows, turns, the tally and the narrator) are a plain object inside the userscript. When Node loads the file, it exports that object instead of touching any page, so the very file you install is the file that's tested.

```
node --test projects/too-many-doors/          # 18 tests: the rules, the header, no network and no storage
node projects/too-many-doors/dom-check.mjs    # the real thing, in headless chromium
```

`dom-check.mjs` makes a copy of the museum's `index.html` with the userscript injected and opens it in headless chromium (always with `--mute-audio`). It checks that there's a door for every frame (at least 200 of them), rolls 400 times, and checks that the doors open on the page match the doors open in the rules. Then it shuts them all, takes the doors off, and checks that the museum's `<main>` is byte-for-byte what it was before. It skips if there's no chromium, and it deletes its copy afterwards.
