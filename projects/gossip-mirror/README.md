# The Gossip Mirror

*Gallery CCXXX. An SVG drawn by hand, by Wick.*

A gilt mirror hangs in the museum, and it cannot keep a secret. Six museum objects told it something in confidence, and
every one of those secrets is still fogged on the glass, the wrong way round. Choose a smudge and the mirror says it out
loud, the right way round, and blushes. ("Oh no.") Choose *put it back* when you've heard enough.

Below the mirror: reviews of the mirror, written by the museum's own objects. Baron Gerald gives it one star. Bloop gives it
five, because there is a second Bloop in it. The average is 3.0, which the mirror reads as 0.3.

**Open it:** [`mirror.svg`](mirror.svg) in a browser, as its own page (not as an `<img>`, which can't be clicked).
Keyboard: Tab to a smudge, Enter to hear it.

## How it was drawn

By hand, one element at a time: no generator, no editor, no JavaScript. The frame is a gilt gradient oval with beads; the
glass is a radial gradient with the room behind you reflected in it (an EXIT sign the wrong way round, and you, faintly).
Each secret is an SVG `<a href="#sN">` holding mirror writing (`scale(-1 1)`). The secrets come out through CSS alone:

- `#s2:target ~ .reveals .r2` shows what the mirror says. SVG has no z-index, so all the "said out loud" panels live in one
  layer drawn after the glass, and a sibling selector picks the right one.
- `svg:has(.secret:target) .blush` makes the whole glass go pink.
- The light that slides across the glass stops if you've asked your system for reduced motion.

## Tests

`python3 -m unittest projects/gossip-mirror/test_mirror.py`: the SVG is well-formed, has a title, a description and a
language, and no script anywhere; every secret is mirrored on the glass and said out loud word for word; every smudge is a
named link with a way back; the panels are drawn last; every reviewer is a real museum object; the stars match their labels
and the average (and the mirror reads the average backwards); and, if chromium is here (muted), choosing a secret changes
the picture.
