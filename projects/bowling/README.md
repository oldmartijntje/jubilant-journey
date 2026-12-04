# Bloop Bowl

*Ten frames. Ten semicolons. One gremlin who is not allowed on the lane.*

The museum bowling alley. Open `index.html` in a browser. It's one self-contained page; the only outside file it uses is the museum's own `../fa-omp` icons (Gerald is `claude-goose`, Bloop is `claude-gremlin`).

## How to bowl

- **Mouse low on the lane** or `←` `→`: slide the ball along the foul line.
- **Mouse up the lane**, mouse wheel, or `A` `D`: aim.
- `Q` `E` or the slider: spin. The front of the lane is oiled; the ball hooks on the dry back end.
- **Hold** the mouse or `Space`: the power meter pumps. **Let go** to bowl.

## What's in the building

- A wooden lane in perspective, with boards, dots, arrows, gutters, kickback walls, a pit and a flickering neon sign. There's also a top-down **PIN-CAM** in the corner.
- Ten pins, and every one is a semicolon (`;`). Simple 2D circle physics: the ball knocks pins, pins knock pins, and pins bounce off the kickbacks back into the rack.
- A proper 10-frame scoreboard (X, /, -, strike and spare bonuses, the 10th frame's bonus balls).
- **Chaos:**
  - **Bloop** sometimes scurries onto a fresh rack and eats a pin. It's gone for that frame, so a strike is off the table. If you knock down everything else, Bloop burps and your next ball counts as 0.
  - **Gerald** sometimes sits in a gutter. Roll into his gutter and he headbutts the ball back onto the lane (HONK).
  - A **STRIKE!!!** sets off a big rainbow banner, a screen shake, a fanfare, a cheering crowd and semicolon confetti.

## Sound

Every sound is made live with the Web Audio API: a rolling rumble (its pitch follows the ball's speed and gets hollow in the gutter), a crunchy pin clatter, a gutter thunk, a crowd cheer, a groan, honks and chomps. The page stays silent until your first click or key press. There's a mute button.

## Scoring tests

```
node projects/bowling/score.test.mjs
```

The scoring lives in `score.mjs`. The page has an identical inline copy (between `SCORE-BEGIN` and `SCORE-END`), so it still works opened straight from disk. The test also checks that the two copies match.

`index.html?demo` bowls the whole game by itself, at triple speed. Add `&seed=N` to get the same chaos every time.
