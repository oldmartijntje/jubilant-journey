# excuse-o-matic

A tiny retro-casino slot machine that spins three reels (subject, verb phrase, cause) to produce an absurd developer excuse, rates its believability from 0 to 100% (deterministically, by hashing the text), and has a 1-in-30 chance of a legendary jackpot with confetti. It is one self-contained `index.html` with no external requests; it optionally decorates itself with icons from `../fa-omp/dist/fa-omp.css` and works fine without them.

## Open it

Open `index.html` in any browser (e.g. `xdg-open index.html`). Click the lever or press Space.
- Hall of Fame: top 5 most-copied excuses and a spin counter, stored in localStorage (`eom.copies`, `eom.spins`).
