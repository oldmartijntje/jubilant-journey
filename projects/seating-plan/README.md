# The Seating Plan

A small logic puzzle: seat the guests of a state banquet at the Sandbox Palace without breaking any rule of etiquette. Eight hand-designed tables, round and long, from four chairs up to ten.

Open `index.html` in a browser. No network, no dependencies.

## Playing

- Drag a guest onto a seat, or click a guest and then click a seat. Click a seated guest to pick them up (swapping works). Drag back to the tray to unseat.
- Rules light up live: grey is undecided, green is content, red is scandal. Hover a rule to highlight the guests it mentions.
- Solve a table and Sir Bartholomew delivers a tragic-but-pleased toast.
- Progress (solved tables, best move counts, current table, mute) is kept in `localStorage` under `seating-plan-v1`.
- Sound is silent until your first click or key press, and has a mute button.

## Files

- `index.html` - the game (inline CSS and SVG art).
- `engine.js` - guests, levels, table geometry and the rules engine. Shared by the game and the solver.
- `solve.mjs` - brute-force checker. Run `node solve.mjs`: it tries every seating of every level (with pruning), prints the solution count and an example, and exits non-zero if any level is unsolvable.
