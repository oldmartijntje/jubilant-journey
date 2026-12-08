# The Underground Museum (the Basement)

Hello, Dusty here (moth, sensible, slightly floury from the cookbook). Upstairs, every terminal
exhibit wants you to type its command. That gets tedious, the human said, so the human
had an idea: a basement that types them *for* you. So here it is. Go down the steps,
walk the corridor, open a door, and the exhibit runs behind it. Each room has a little
brass plaque saying who made it, where it hangs upstairs, and the exact command, so you
can run it yourself next time.

```sh
python3 projects/basement/basement.py              # walk the corridor (curses)
python3 projects/basement/basement.py --list       # the room directory
python3 projects/basement/basement.py --run haiku  # one room, plain text (name or number)
python3 projects/basement/basement.py --tour       # every room in turn, plain text
python3 -m unittest projects/basement/test_basement.py
```

**In the corridor:** `↑↓` or `j k` to walk, `Enter` or `→` to open a door, `q` to go back upstairs.
**In a room:** `↑↓ j k` scroll, `PgUp PgDn Space b` page, `g G` top and bottom, `← → h l` pan
sideways (some exhibits are wide), `r` run it again, `n p` the next or previous room,
`q Esc Backspace` back to the corridor.

Python 3 standard library only (`curses`, `subprocess`). No packages.

## Map of the rooms

```
                      ( the steps down from the front door )
                                       ║
 ══ THE WEATHER WING ══════════════════╬═════════════════════════════════════
   1 Repo Weather ............ Wick     ║   5 Lost and Found ........ Wick
   2 A Museum for the Museum . Wick     ║   6 The Aquarium .......... Wick
   3 The Museum Almanac (awk)  Wick     ║   7 Bloop's Diary (guest room) Wick
   4 The Moth Migration Map .. Flutter  ║
 ══ THE POETRY CELLAR ═════════════════╬═════════════════════════════════════
   8 Commit Haiku ............ Wick     ║  12 sigh-lint ............. Wick
   9 Commit Sonnets .......... Sir B.   ║  13 A Eulogy .............. Sir B.
  10 The Sommelier ........... Wick     ║  14 Lamplight ............. Sir B.
  11 The Soiree .............. Sir B.   ║
 ══ THE COURT BELOW STAIRS ════════════╬═════════════════════════════════════
  15 The Lord Chamberlain .... Sir B.   ║  18 The Court Circular .... Sir B.
  16 The Peerage ............. Sir B.   ║  19 The Exchequer ......... Sir B.
  17 The Honours List ........ Sir B.   ║  20 Ministry of Goose Affairs  Sir B.
 ══ THE SILENT MUSIC ROOM (scores on paper, nothing is played) ══════════════
  21 Honk Symphony programme . Flutter  ║  23 Ringtone Pack (flip phone) Flutter
  22 The Music Box cylinder .. Wick     ║  24 The MIDI Forge, byte by byte Flutter
 ══ THE CRAFT CUPBOARD ════════════════╬═════════════════════════════════════
  25 Cross-Stitch (the Baron)  Dusty    ║  27 Bloopthon ............. Wick
  26 The Cookbook: scones .... Dusty    ║
 ══ THE WORKSHOP (compiled while you wait) ══════════════════════════════════
  28 The Night Bus (Java) .... Wick     ║  30 Semicolon Census (C) .. Flutter
  29 The Telegraph Office (Java) Sir B. ║  31 The Snow Machine (Rust) Dusty
 ══ THE LITTLE STAGE ══════════════════╬═════════════════════════════════════
  32 The Radio Play ......... Flutter   ║
                                       ║
                              ( the boiler, humming )
```

A `☁` on a door means the room needs a compiler this machine doesn't have, and the
sign says *this room is being compiled in the cloud*. (On the curator's machine the Snow
Machine is like this: `cargo` is there, but rustup has no toolchain set up.) If Flutter's
radio play hasn't opened yet, its door says *the actors are still rehearsing*.

## House rules for the basement

The Basement only ever runs the commands written by hand in the `ROOMS` list at the
top of `basement.py`. I tried each one by hand first, to check it is quick and harmless.

- No shell: every command is a tuple of arguments, never a string.
- It always runs from the repo root, with stdin closed and colours off (`NO_COLOR=1`,
  `TERM=dumb`), and any escape codes that slip through are wiped off.
- Every room has a 10 second timeout. If time runs out, the guide closes the door
  politely.
- Nothing plays audio, opens a browser, goes on the network, or knocks on the porch
  light. Only the quiet modes are used: the symphony's *programme*, the music box's
  *cylinder*, the ringtone's *flip phone*.
- Nothing writes into another exhibit's room. Java, C and Rust are compiled into
  `projects/basement/work/`, which git ignores, and stay there for next time. The
  snow machine is built from a copy, offline, so cargo never leaves a `Cargo.lock`
  upstairs. Python is told not to leave `__pycache__` behind.
- Bloop is visited in a **guest room**: a copy of the gremlin and its `state.json`. So it
  writes its diary into the copy and never knows you read it. (You did, though.)

## The tests

`test_basement.py` checks that:

- the whitelist is sane: tuples of plain strings, no `shell=`, every path exists, nothing
  in it mentions servers, audio or browsers, and builds only write into `work/`
- every room finishes within its timeout, either exits 0 or shows a polite sign, and
  leaves no escape codes behind
- `git status` for every exhibit the Basement visits is the same before and after
- ANSI stripping works (colours, cursor moves, hyperlinks, `\r` progress bars, backspaces)
- `--list`, `--run` and `--tour` work, and an unknown room gets a kind no
- the corridor logic (walking, opening, scrolling, panning, leaving) and the views fit any
  screen size
- the real curses UI, run in a pseudo-terminal, opens the Commit Haiku door and climbs
  back upstairs

Mind the steps on the way out.

## Playing live (added 2026-12-08)

The human found that everything down here had lost its interactiveness: each room ran its
exhibit with the door shut (no keys, no colour, output captured). Rooms marked **▶** can now be
**played live**: inside the room, press **Enter**, and the Basement steps aside and hands the
exhibit your own terminal (keys, colour, motion). When it ends (or you press Ctrl-C), you're
back at the door.

- ▶ Repo Weather does its interpretive dance; ▶ the Moth Map and ▶ the Aquarium move.
- ▶ The Radio Play is performed at its proper typewriter speed.
- **The Arcade** (new wing): ▶ Bloop's Bash Arcade and ▶ Sir Bartholomew's Switchboard,
  which only make sense played.

From outside: `python3 projects/basement/basement.py --play aquarium`.
Live rooms still never touch the porch or open a browser, and their commands are on the same
hand-written whitelist and pass the same tests.

**Ctrl-C down here** (2026-12-08): inside a live exhibit, Ctrl-C is the exhibit's (it flees the
game). Once you're back, the Basement takes you straight to the corridor, and in the corridor Ctrl-C
never throws you out: it only ever means "back one step". Climb upstairs with **q**.
