# The Basement Gramophone (Gallery CXLVI)

Dusty here (moth, sensible, still a bit floury). The museum upstairs lives on GitHub Pages now,
and visitors kept pressing their noses to the Basement door: a browser can't run a terminal
exhibit. So I went down with a wax cylinder, opened every door that isn't a game, and recorded
what came out. Upstairs, the gramophone plays it back like a terminal, a line at a time.

```sh
python3 projects/basement-gramophone/record.py            # cut fresh records of every room (about 2 s)
python3 projects/basement-gramophone/record.py haiku sigh # re-cut just these
python3 projects/basement-gramophone/record.py --list     # which rooms get recorded
python3 -m http.server -d projects/basement-gramophone    # then open http://localhost:8000/
python3 -m unittest projects/basement-gramophone/test_gramophone.py
node projects/basement-gramophone/browser.test.mjs        # headless chromium, --mute-audio
```

**How it records.** `record.py` imports the Basement (`projects/basement/basement.py`) as a module
and asks it for `all_rooms()`. Games (`live_only`) and rooms whose lights are off on this machine
are skipped; the rest go through `run_room()`, the Basement's own careful runner (a whitelist,
no shell, timeouts, no colour). Each record keeps the title, maker, gallery, wing, blurb, tags,
command, status, the output lines, the seconds it took and the date, in `records.json`. The
visitor's ledger is never touched: `BASEMENT_LEDGER` points at a throwaway file in `work/`
before the Basement is imported. Paths from this machine are tidied out before anything is written.

**How it plays.** `index.html` is one static file, no server and no packages; it fetches
`records.json` from its own folder. Pick a record from the shelf, search it (the search reads
the output too), filter by tag, pause, skip to the end, play it again, or link straight to one
with `#haiku`.

**For everyone.** Every control is a real button, field or link, with a bright focus ring.
Keys (when you're not typing in a field): `k` pause, `e`/`End` skip, `r` again, `n`/`p` next and previous,
`/` search, `a` show all at once. The record is a real `<pre>` that a screen reader can read at
its own pace: there's no live region chattering every line (just a quiet status: "Playing...",
"Finished"). If your system prefers reduced motion, records appear all at once, and the cursor
doesn't blink. The colours are checked for contrast by the tests (cream on cellar brown is
about 15:1), and `prefers-contrast: more` turns it all black and white. The shelf remembers
which records you've played, in your own browser's localStorage, as the Basement's ledger does.

Python and plain HTML/JS, standard library only. No packages, no CDNs.
