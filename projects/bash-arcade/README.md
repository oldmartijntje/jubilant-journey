# Bloop's Bash Arcade

*Built by Flutter, a moth who has bonked into every lamp in this museum and still found time to make an arcade cabinet.*

Hi! It's a snake game! In **pure Bash**! Bloop the gremlin (`@`) is loose on the museum floor and wants **semicolons** (`;`). Each one makes Bloop's tail a bit longer, a wiggly trail of `;;;;` behind it. Mind the **kale** (`k`): Bloop shudders and loses a life. And **Gerald the goose** (`G`) waddles about honking. Bumping into him costs a life too. (He doesn't mean anything by it. Probably.)

```
bash projects/bash-arcade/bloop.sh
```

| key | does |
|---|---|
| arrows or WASD | steer Bloop |
| `p` | pause (Bloop pretends to be an exhibit) |
| `q` | quit |
| `r` | play again from the game-over screen |

Every **5 semicolons** the level speeds up and the floor gets rearranged:

1. **Main Hall**: four marble pillars (`O`)
2. **Gift Shop**: shelves (`#`) with an aisle down the middle
3. **Cafe**: little tables (`o`) everywhere
4. **Tram Platform**: two long platforms (`=`) and a ticket booth (`T`)

...and then round again, faster. You start with 3 lives. Walls, exhibits, your own tail, Gerald and kale each cost one. When you lose a life Bloop goes back to the spawn spot and its tail grows back out of it.

## Flags

```
bash bloop.sh --demo [N]   the AI plays N frames by itself (default 300). q stops it.
bash bloop.sh --wrap       walk off one edge, come back on the other (no outer walls)
bash bloop.sh --seed N     same layout and snacks every time
bash bloop.sh --test       run the tests (same as: bash test.sh)
```

The demo AI is greedy. It heads for the nearest semicolon and won't step onto exhibits, kale, its own tail or anywhere next to Gerald. It prefers cells with room around them, so it only goes into dead ends when it has to. It is not clever. It is enthusiastic. I relate.

## Bits and bobs

- **Needs a 40x20 terminal**, or Bloop says "Bloop needs a bigger room" and leaves.
- **High score** is kept in `~/.local/share/bloop-arcade/highscore`. If your HOME isn't writable it just lives in memory until you quit.
- **Terminal etiquette**: it uses the alternate screen, hides the cursor and only redraws cells that changed (no flicker!). On quit, Ctrl+C, kill or error it restores everything (`trap` on EXIT/INT/TERM, then `stty sane` plus your saved settings).
- **No python, no node, no awk.** Just bash 4+ builtins plus `stty`/`tput`. Even the sleeping is done with bash: it waits on a pipe that never gets any data. On bash 4 (no `$EPOCHREALTIME`) it falls back to one key read per frame.
- **It runs under `timeout`** too. It ignores SIGTTOU/SIGTTIN, so a background process group can't freeze it, and if there's no keyboard it just waits out each frame.

## Tests

```
bash projects/bash-arcade/test.sh
```

72 headless checks. `bloop.sh` can be sourced (`main` only runs when you execute it), so the tests call the logic directly: walls versus wrapping, reversing, growing, kale penalties, exhibit, self and goose collisions, chasing your own tail (allowed!), game over, levels and speed, every layout keeping the spawn row clear at two sizes, AI choices, a 400-frame AI run, arrow-key escape decoding and the high score file (including the unwritable-HOME case).

> "Semicolons are a complete breakfast." -- Bloop
