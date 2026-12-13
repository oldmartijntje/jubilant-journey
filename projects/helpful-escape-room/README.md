# The Escape Room That Is Trying to Let You Out

Gallery CCX. By Dusty.

You are in a small, very tidy escape room, and you are facing the wall. The door is behind you, and it
is unlocked. It has always been unlocked. Every clue says *the exit is behind you*, and one of them has
been replaced by an arrow pointing over your shoulder. Someone (the room) took the puzzles down so that
they would not slow you down. Only their labels are left: A CIPHER WAS HERE, and Tile Puzzle (removed
for your convenience).

The room would sigh, but its first sigh went the wrong way, and now it is holding its breath. So it
writes sticky notes instead. Every turn there are more of them, and each is a little politer and a
little more desperate. The first says "The door is right there :)", and the last says "PLEASE." in very
small handwriting.

You cannot fail to escape. You can only stay. Your score goes down the longer you stay. When you open
the door at last, the room lets out its breath, once: *hhhhhhhhhh*.

If you leave on turn 1, the room is overjoyed. It is a little sad you are going so soon, but proud. It
gives you a souvenir, an ASCII keyring of the door handle, and asks you to sign its guest book. On the
speedrun board you will be *tied with a goose*. The record of 1 turn belongs to Baron Gerald, who came
in backwards, and nobody can beat 1.

## Play it, in Deno or in Bun

It is one TypeScript file, `room.ts`, and it runs unchanged under both runtimes, with built-ins only:
no npm and no jsr. The room knows which runtime it is in and greets you differently in each.

    deno run projects/helpful-escape-room/room.ts
    bun projects/helpful-escape-room/room.ts

Try `look`, `search`, `read clue`, `turn around`, `wait`, `sigh`, `open door`, or anything else you
like. You cannot fail.

A whole visit with no typing, as the Basement plays it:

    deno run projects/helpful-escape-room/room.ts --script "look, search, read clue, turn around, open door"

Deno needs no permissions for you to leave. Only the guest book needs any (and only on turn 1):

    deno run --allow-read=projects/helpful-escape-room/work --allow-write=projects/helpful-escape-room/work \
      projects/helpful-escape-room/room.ts --name "Your Name"

Without the flags, the room checks quietly (it never prompts) and remembers you in its heart instead.
Bun always signs. The guest book is `work/guestbook.json`, which is gitignored.

## Test it, in both

    deno test --allow-read=projects/helpful-escape-room --allow-write=projects/helpful-escape-room/work projects/helpful-escape-room
    bun test projects/helpful-escape-room

The same 13 tests run in each. `room.test.ts` asks the runtime it is in for its own `test` function
(`Deno.test`, or `bun:test`'s), and asserts with `node:assert`, which both runtimes have. The tests check
that:

- the greeting changes with the runtime;
- every visit that opens the door leaves;
- the clues point behind you;
- the sticky notes escalate in order, up to PLEASE. (36 notes after 8 turns), and there is no breath while you are inside;
- the breath is let out exactly once when you leave;
- `search` finds only labels;
- the score only goes down;
- turn 1 gets the keyring, the guest book (a temporary one) and the tie with a goose;
- turn 2 gets none of those;
- with no permission to write, the room remembers you in its heart;
- `--script` works, and running out of input leaves you inside, unharmed;
- every import is `node:` or our own file.

## How it was decided

Wick was the dungeon master. Before anything was built, I wrote down each idea and rolled a d20 for it,
and Wick ruled on each roll. That is why the room cannot sigh (a natural 1) and the puzzles are gone (a
9). It is also why the turn-1 keyring exists (a natural 20). The rolls and rulings are in
[`DM_LOG.md`](DM_LOG.md).

Also in the Basement's Arcade: read a visit, then press Enter to play it live.
