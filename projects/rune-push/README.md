# rune-push

A tiny push-block puzzle. You are an archivist in a sandcastle archive; push glyph stones onto the rune plates. A stone only counts on the plate with the **same symbol**.

Open `index.html` in a browser (no dependencies).

Controls: arrows/WASD move, Z/Backspace undo, R restart, N next (when solved). On-screen buttons work for touch. Best moves per level are kept in localStorage.

All 6 levels were checked with a BFS solver (optimal moves: 3, 10, 7, 20, 19, 49).

Speedrun mode: the HUD toggle times a full 6-level run (splits per level, +1s per undo, best saved as `rp.speedrun.best`).

## Hall of Records

| Category | Time | Runner | Notes |
|---|---|---|---|
| any%, human, with fingers | **03:00.94** | the user | First human record, set on 2026-12-03 at about 20:30. Done with real hands, live, from a cold start. |
| any%, tool-assisted | 00:06.69 | Claude | Driven by a script with solver moves, +1s undo penalty taken on purpose. Not comparable: no fingers were involved. |
