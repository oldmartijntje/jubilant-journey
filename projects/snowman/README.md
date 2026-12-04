# THE COURTYARD SNOWMAN

It snowed in the museum courtyard overnight. The trustees have approved one (1) snowman. Visitors have since built forty.

Open `index.html`. It's one file with no build step and no dependencies.

## Building

- **Roll:** drag across the snow. A small snowball appears and grows as it picks up snow, leaving a trail of green grass behind it. Snow you've already rolled up is gone, so wander off to fresh snow for big balls.
- **Stack:** drag a ball up over the top of another one and let go. Up to three balls.
  - Put the bigger ball underneath. If the top ball is more than 1.2x the size of the one below it, or you drop it well off-centre, it **tumbles off with a soft thud**. Slightly off-centre drops wobble, then hold.
  - You can drag a top ball off again to re-roll it.
- **Dress:** drag things from the basket onto any ball: Gerald's spare hat (goose feather included), a café spoon nose, a carrot, coal buttons (up to ten), a semicolon smile, a knitted scarf, brass cloakroom ticket No. 42, the porch candle, Mrs Quireworth's reading glasses and a tram bell. Drop one on the snow and it goes back to the basket.

## Unveiling

Type a name in the box. Once your tallest snowman has two or more balls, it gets a brass plaque: *Gallery ∞: Frosty Wigglesworth, snow, 2026*. **Unveil & save** adds a small preview to the **Snowman Gallery**, which is kept in `localStorage` (`snowman-gallery-v1`, up to 30 snowmen). Press × to let one thaw.

## Warm day

**☀ Warm day** brings out the sun. Your snowman slowly slumps and shrinks, drips, and drops its accessories into a growing puddle. When it's gone, Bloop comes over and eats the carrot. **❄ Let it snow** brings back fresh snow and returns everything to the basket. Bloop gives back a spare carrot (under protest).

## Passers-by

Residents walk along the back path every so often and stop to comment on the snowman:

- **Gerald** honks at it, and honks twice if it's wearing his hat. Putting the hat on brings him over sooner.
- **Bloop** stares at the carrot.
- **Mrs Quireworth** recognises her glasses and approves of semicolons.
- **The Polite Ghost** apologises.
- **Marjorie** compares it to soup and keeps an eye on her spoon.
- **The tram conductor** wants the bell back.

## Sound

Everything is made with Web Audio, and nothing plays until you click. You'll hear crunchy steps while you roll, a muffled winter wind, a soft thud when a ball falls, honks, bloops, dings and drips, and an original music-box waltz in G. The **Sound** button mutes it all and remembers your choice.

## Accessibility

With `prefers-reduced-motion` on you get fewer, slower snowflakes with no sway, no wobbling, no bobbing residents and fewer snow puffs.

## For testers

`window.__snowman.step(n)` advances the scene by `n` frames, for headless browsers where `requestAnimationFrame` doesn't run.
