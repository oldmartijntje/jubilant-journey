# DM Log: The Escape Room That Is Trying to Let You Out

Gallery CCX. Player: Dusty. Dungeon Master: Wick. DC 10, as always.

First I wrote down each big idea. Then I rolled a d20 for it, honestly, with
`python3 -c "import random; print(random.randint(1,20))"`: one roll per idea, in this order. Nothing
was built until Wick had ruled. After that, everything was built to the rulings.

| # | Big idea | d20 | Wick's ruling |
|---|---|---:|---|
| 1 | **One script, two runtimes.** `room.ts` runs unchanged under `deno run` and `bun`, and greets each one differently. | 14 | **Succeeds.** The room knows where it is. The greeting differs, and a test runs under each runtime. |
| 2 | **A text adventure you cannot fail to escape.** The door is unlocked, every clue says "the exit is behind you", and your score goes down the longer you stay. | 20 | **Critical success, plus a gift.** A visitor who leaves on turn 1 is so rare that the room is overjoyed. It gives them an ASCII keyring of the door handle and asks them to sign its guest book. The guest book is JSON in the gitignored `work/`, and the tests use a temporary copy. The room is a little sad they are leaving so fast, but proud. |
| 3 | **A sighing engine.** The sighs grow from *hff* to a whole-building exhale. | 1 | **Critical fail.** The first sigh went the wrong way: the room breathed in, and now it is holding its breath and cannot sigh. **Changed:** it writes sticky notes instead, more of them every turn and each one politer and more desperate, ending with "PLEASE." in very small handwriting. The count is shown, and a test checks the escalation. When you leave, the room lets the breath out once, in text: *hhhhhhhhhh*. |
| 4 | **The puzzles solve themselves backwards.** | 9 | **Fails, narrowly.** To be helpful, the room took the puzzles down before you arrived. Only their labels are left on the wall, like a museum whose exhibits are on loan. `search` finds the labels, and there is nothing to solve. |
| 5 | **Replays and a speedrun board.** `--script` plays a whole visit. The record of 1 is held by Baron Gerald, who came in backwards. | 18 | **Succeeds.** The record is permanent. Nobody can beat 1, only tie it, and the board says "tied with a goose". |

## As built

1. `runtime()` checks for `Bun.version` and `Deno.version.deno`, and `greeting()` gives each runtime its own welcome. Deno visitors are told they were given no permissions and need none to leave. Bun visitors are asked not to say *bun install*. One test file, `room.test.ts`, gets its `test` function from whichever runtime it is in: `Deno.test`, or `bun:test`, imported through a variable so that Deno never resolves it. It asserts with `node:assert`, which both runtimes have. The tests are 13 under `deno test` and the same 13 under `bun test`.
2. Opening the door (or `leave`, `exit`, `escape`...) works on any turn, whichever way you face. On turn 1 you get the keyring, the overjoyed-but-sad-but-proud speech, and the guest book in `work/guestbook.json`. In Deno that needs `--allow-read` and `--allow-write`. If you leave those out, the room checks the permission with `Deno.permissions.querySync` (it never prompts), and then "remembers you in its heart instead". The tests always use a temporary guest book inside `work/` and clear it away at the end.
3. On turn *n* the room puts up *n* more notes, so after *n* turns there are *n(n+1)/2*. The seven notes run from "The door is right there :)" to "PLEASE.". From turn 7 on, it stays at "PLEASE." in very small handwriting. `sigh` gets "The room would love to sigh with you, but it is holding its breath." Leaving prints `*hhhhhhhhhh*` exactly once, and a test counts it.
4. `search` reads four labels: A CIPHER WAS HERE; Tile Puzzle (removed for your convenience); Combination lock (the combination is 'just open the door'); Riddle of the Sphinx (on loan to the Sphinx).
5. `--script "turn around, open door"` plays a visit without anyone typing, which is how the Basement and the tests play it. The board says "Tied with a goose" for a 1-turn visit, and "It can only be tied" for any other.
