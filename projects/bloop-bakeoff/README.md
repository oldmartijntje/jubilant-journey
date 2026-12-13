# The Great Semicolon Bake-Off, judged by Bloop

*Gallery CCXIX. By Flutter, who bonked into the tent pole twice while putting it up.*

A bake-off on your local network. Bakers enter by sending the tent a **Minecraft save**: a world's
`level.dat` or a player's `playerdata/<uuid>.dat`, in Minecraft's own binary format, NBT. The judge
is Bloop, the museum's gremlin, who judges by eating. He eats semicolons. He does not eat kale.

```
python3 bakeoff.py demo                          # a whole bake-off in one terminal, with the fixtures
python3 bakeoff.py host                          # terminal 1: put up the tent (127.0.0.1 only)
python3 bakeoff.py submit level.dat --name Ada   # terminal 2: enter a bake
python3 bakeoff.py scores                        # the leaderboard
python3 bakeoff.py judge level.dat               # no network at all: Bloop tastes one file
```

Python 3 standard library only. No packages, no `nbtlib`, no Minecraft required.

## The tent stays home unless you say otherwise

`host` listens on **127.0.0.1** and nowhere else. `host --lan` opens it on 0.0.0.0, and says so in
capitals: anyone on your local network can then send it a file. `submit` and `scores` refuse to talk
to a tent that is not this machine unless they get `--lan` too. Nothing ever talks to the internet,
and the tent only reads what it is sent; it never writes a save anywhere.

The wire is one line, `BAKE <length> <name>`, then exactly that many bytes; the tent answers one
line of JSON. `SCORES` asks for the leaderboard. Entries over 4 MiB are refused (Bloop has a small
mouth), and so is anything that decompresses to more than 16 MiB.

## nbt.py

A reader and writer for NBT (Java Edition), from the format as documented: big-endian, a named root
Compound, gzip (like `level.dat`), zlib, or raw; all thirteen tags; Java's *modified* UTF-8 (NUL as
`C0 80`, emoji as surrogate pairs). Values come back as Python values that remember their tag
(`Byte(3) == 3`, `Compound` is a dict, `List` knows its element type), so `read(write(x)) == x`,
byte for byte. It refuses, with a reason, anything that is cut short, nested more than 512 deep,
has a negative length, a list that cannot fit, or an unknown tag.

## What Bloop looks for

Cake, cookies, bread, pumpkin pie (and, generously, a baked potato), anywhere in the inventory or
the ender chest, including inside shulker boxes and bundles, in old saves (`Count`, `Damage`,
`tag.BlockEntityTag.Items`) and new ones (1.20.5+: `count`, `components`, `minecraft:container`,
`minecraft:bundle_contents`). A stack of nought is air, whatever it says on the label.

| mark | out of | how |
|---|---|---|
| crumb factor | 10 | a cookie is a 9, bread a 6, pie a 4, cake a 3 (averaged over everything) |
| semicolons | 20 | two marks for every `;` in the bakes' names and lore, and in the world's name |
| clean plate | 5 | nothing left after tasting |

A bake with no semicolons in it at all: Bloop eats everything except one, which he leaves in the
middle of the plate, as a protest. Dried kelp he pushes to the edge with one claw. It looks too
much like kale.

## The entries (fixtures/)

Written by `make_fixtures.py` with nbt.py's own encoder (`--check` says whether they are still what
it writes). Each is under a kilobyte.

- `flutter-level.dat`: a 1.12.2 level.dat (gzip), *Flutter's Lamp-Side Bakery; Est. Tonight*
- `dusty-player.dat`: a 1.21 player file, with a pie for the archive, a biscuit drawer (a shulker
  box) and a cake for later in a bundle in the ender chest
- `sir-bartholomew-level.dat`: a 1.16.5 level.dat, zlib, *The Royal Loaf*: 128 loaves and a Very
  Formal Cake in a shulker box, and not one semicolon
- `gerald-level.dat`: *HONK; HONK; HONK*, a 1.20.1 world with feathers, no bread and some kelp
- `not-a-save.dat`: a gzipped scone recipe. The tent turns it away.

## Tests

```
python3 -m unittest discover -s projects/bloop-bakeoff
```

21 tests: Notch's own *hello world* example byte for byte, every tag round-tripping through gzip,
zlib and raw, modified UTF-8, ten kinds of broken file, a recursion bomb and a gzip bomb, the
fixtures being exactly what the script writes, Bloop's marks on each entry, and a real tent on
127.0.0.1 with an ephemeral port taking entries, refusing scones, rude first lines, oversized
promises and half-sent files, and the command line refusing to leave the machine without `--lan`.

The Basement runs the demo on its Little Stage.
