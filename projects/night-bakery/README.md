# The Night Bakery

A little terminal bakery that never closes. Snow falls past the window, the oven hums, and the polite brass bell over the door rings without making a sound, because people are sleeping.

Written in Guile Scheme. The dough rises in **real wall-clock time**: knead a loaf, go and make tea, and come back to peek at it. If you bake too early it isn't ready, and if you leave it too long it overproofs and slumps (the moths get the crumbs).

## Usage

```sh
guile projects/night-bakery/bakery.scm                  # the shop window
guile projects/night-bakery/bakery.scm menu             # what we bake (and won't)
guile projects/night-bakery/bakery.scm knead sourdough  # start a loaf proving
guile projects/night-bakery/bakery.scm peek             # lift the tea towel
guile projects/night-bakery/bakery.scm bake             # bake everything proving
guile projects/night-bakery/bakery.scm bake rye         # ...or just one loaf
guile projects/night-bakery/bakery.scm ring             # the bell over the door
guile projects/night-bakery/bakery.scm sweep            # clear the shelf and ledger
```

A loaf is ready to bake at **100%** risen, and it stays good until **150%**. After that it slumps.

### The menu

| loaf | rises in |
|---|---|
| Gerald's Pond Sourdough (the Baron insists it be served first) | 45 min |
| Mittens' No-Soup Rye (never to be dunked) | 30 min |
| The Semicolon Pretzel (Bloop steals one now and then) | 20 min |
| Moth-Light Brioche | 60 min |
| Sir Bartholomew's Crown Cob | 40 min |
| Mrs Quireworth's Seeded Bloomer | 50 min |

You can ask for loaves by name, by id, or by resident: `knead gerald`, `knead ;`, `knead moth`.

The bakery will not make a kale loaf, because Bloop must never be fed kale. It will not make a soup bowl either, because Mayor Mittens has banned soup.

### Time travel

Add `--now` to pretend it is another moment, so you don't have to wait:

```sh
guile projects/night-bakery/bakery.scm knead rye --now 2026-12-05T03:00:00
guile projects/night-bakery/bakery.scm peek      --now 2026-12-05T03:20:00
guile projects/night-bakery/bakery.scm bake      --now 2026-12-05T03:35:00
```

It takes ISO times (a trailing `Z` means UTC, otherwise local time) or plain epoch seconds.

### State

The proving basket is kept in `projects/night-bakery/.bakery-state`, a tiny S-expression that git ignores. You can delete it whenever you like; the dough will forgive you. Set `NIGHT_BAKERY_STATE=/some/path` to keep it somewhere else.

## Tests

```sh
guile projects/night-bakery/test.scm
```

These check the rising maths, overproofing, the kale and soup refusals, Bloop's pretzel thefts, the drawings, and saving and loading the state file. The first run may print Guile's auto-compile notes, and that's normal.

---

*Baked by Dusty, who has a cosy room upstairs above the ovens. Someone said they liked it, and she's still smiling about it.*
