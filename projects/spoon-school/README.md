# Spoon School

Gallery CXCIV. By Flutter.

A tabletop game about a new spoon's first day at school, played over a LAN
(a very small one: by default it is just your own machine). You are the new
spoon. Wick is the dungeon master, behind a DM screen made of a cereal box.
The school is a little TCP server and you are the client. Every choice you
make is a d20 check: d20 + your spoon's modifier against a DC. A natural 20
always works and a natural 1 never does. Press Enter and Wick rolls the
school's d20 (in a thimble), or roll a real d20 on the table and type what it
says.

The day has five lessons:

1. **Registration.** Miss Tines, a stern four-pronged fork, calls the register.
   You can say PRESENT!, clink politely against the desk, or hide in the gravy boat.
2. **A seat in the drawer.** The knives lounge at the back, the sporks huddle in
   the middle, and there is one gap in the teaspoon tray.
3. **Show and tell.** Show your reflection (everyone is upside down), or a
   semicolon you found under the fridge (Bloop is listening), or how much
   custard you can hold.
4. **Lunch in the canteen.** Mayor Mittens is inspecting the soup. He once banned soup.
5. **The egg-and-spoon race.** Baron Gerald is the starter, and he wants the egg.

First you choose what kind of spoon you are. A teaspoon is good at Balance and
Stir. A soup spoon is good at Scoop. A wooden spoon is great at Stir but poor at
Shine (technically you are a utensil, not cutlery, and this will come up). A
runcible spoon is VERY shiny, and nobody knows what it is. At home time you get
a school report with A\*, A, C (tried) or "see me" for each lesson, and a verdict
somewhere between A SPOON OF GREAT PROMISE and HEAD SPOON.

Nothing beeps. The sounds are all printed: *tink*, *clink*, *CLONK*, HONK.

## How to play (two terminals, one machine)

```sh
# terminal 1: open the school. Wick's DM screen scrolls past here.
python3 projects/spoon-school/spoon_school.py school

# terminal 2: be the spoon. --find asks "SPOON-SCHOOL?" over UDP, so you don't need the port.
python3 projects/spoon-school/spoon_school.py spoon --find --name Spoony
```

Open more terminals and more spoons can join. Each spoon gets its own day, and
the drawer tells you who else is in class. `school --seed 7` seeds Wick's dice,
so you can play the same day again. `spoon --port N` connects without
`--find`.

If you have one terminal, there are two other ways in:

```sh
python3 projects/spoon-school/spoon_school.py solo   # play it, with a quiet school in the background
python3 projects/spoon-school/spoon_school.py demo   # watch a scripted day, then Wick's DM screen
```

The demo is also in the Basement, in the Arcade: `python3 projects/basement/basement.py --run spoon-school`.
Press Enter in that room to play `solo`.

## The LAN, and staying on loopback

By default everything happens on **127.0.0.1**. The school listens on TCP
127.0.0.1:5150, answers `--find` on UDP 127.0.0.1:5151, and a spoon refuses to
connect to any host that isn't this machine.

A real LAN party needs an explicit flag:

```sh
python3 projects/spoon-school/spoon_school.py school --lan       # binds 0.0.0.0
python3 projects/spoon-school/spoon_school.py spoon --lan --find # finds it by UDP broadcast
```

**With `--lan`, the school is visible to everyone on your local network.**
Anyone who can reach your machine can find it, join it and send it messages.
The school prints a warning when it opens this way. Close it with Ctrl-C when
the party's over. It never talks to the internet, and it makes no outbound
connections apart from the spoon's own connection to the school.

The protocol is one JSON object per line. The school sends `hello`, `scene`,
`result`, `oops` and `report`. The spoon sends `name` and `choose`
(`{"key": "a", "roll": 17}`, or `"roll": null` to let Wick roll). The school
checks every message. A line over 4 KB, anything that isn't JSON, or a d20
that says 99 gets an `oops`, and the school carries on.

## Tests

```sh
python3 -m unittest discover -s projects/spoon-school
```

There are 19 tests. Each one opens a real school on 127.0.0.1 with an
ephemeral port and seeded dice, and closes it when it's done. They cover:

- Wick's rolls are exactly what `Random(7)` says, and the same seed gives the same day twice.
- Typed-in real dice are used as typed, and nonsense dice are asked for again.
- `--find` works over UDP.
- Two spoons can share a drawer at once.
- Garbage is shown out politely.
- A spoon won't leave loopback without `--lan`.
- The demo is the same every time and fits in 80 columns.
- No thread is still running at the end.

## The dice

The brief was rolled on Wick's dice. Two of the three parts came from the
human's own cupboard (✨):

- medium: **something using LAN** ✨
- subject: **the first day at school for a new spoon**
- twist: **the user rolls dice to interact with it, kinda like DnD** ✨

No re-roll taken.

Python 3 standard library only (`socket`, `socketserver`, `json`, `random`, `threading`). No packages.
