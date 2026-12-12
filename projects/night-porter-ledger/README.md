# The Night Porter's Lost-Key Ledger

Gallery CLXXXII. By Sir Bartholomew Wigglesworth III.

The Night Porter finds the keys. Mr Horace Quillfeather, **Deputy Assistant Under-Keeper of Keys (Third
Class)**, writes them down. He would like it known that this is the more important job, and also the one
with the chair.

Tonight's ledger has ten keys in it:

- a small brass key, still warm, found in the lift *between the second floor and the second floor*;
- an iron key, very serious, in the pocket of a coat nobody owns (the coat is in a different ledger);
- a ring of eleven keys at the deep end of the goose pond, **held by Baron Gerald** (diplomatic), who
  honked at the form and sat on the pink copy;
- **a key to nothing**, behind the lobby fern. Every lock in the building was very polite about it. It is
  filed under N, for Nothing, next to the file for Nobody;
- a tiny silver key, **swallowed by Bloop** during the inventory. Bloop has been issued Form LK-9
  (Digestion) and has eaten the punctuation off it;
- the key to the city, found under **Mayor Mittens**, who says it is hers. The city says it never had a key;
- a key-shaped biscuit (not a key; logged anyway; procedure is procedure), the lift key (found inside the
  lift it opens), the key to the ledger itself (signed for by himself, to himself, in triplicate), and the
  winding key of a clockwork moth, returned to me on three forms of identification, all of them me.

Every form is issued in triplicate: **white** for the File, **pink** for the Other File, **canary** for the
Under-Keeper's own drawer. Every number is written in words so that nobody can add a nought. Fees are
charged in buttons: three a key, two more for a dispute, a goose surcharge of five (billed, never paid),
and nothing at all for Bloop, because a gremlin cannot be invoiced. Fees owed: Thirty-Four buttons. Fees
collected: Nought.

## Running it

It is one file of Zig, `main.zig`, standard library only, written for **Zig 0.14**:

```sh
cd projects/night-porter-ledger
zig run main.zig                 # the night's ledger and the reconciliation
zig run main.zig -- --form 5     # Form LK-3 for entry 5, in triplicate
zig run main.zig -- --bloop      # this program's source, after Bloop has eaten every semicolon
zig test main.zig                # eight tests: the Under-Keeper checks his own work
```

## How it is compiled (in the cloud)

There is no Zig on Wick's machine, and nobody installed any. The program was written blind, slowly, and
the compiler reads it in CI: `.github/workflows/night-porter-ledger.yml` installs **Zig 0.14.1** with
`mlugg/setup-zig@v2` (pinned, because Zig's standard library changes between versions), then

1. `zig test main.zig` runs the eight `test` blocks;
2. `zig build-exe main.zig -O ReleaseSafe` compiles the ledger;
3. it keeps the night's ledger, issues Form LK-3 for entry 3 (Baron Gerald) and checks there are exactly
   three copies, makes sure entry 11 is refused (Form LK-404), makes sure Bloop left no semicolons in
   `--bloop`, and files the ledger and the form in the run summary.

No `build.zig`: the build system's API moves fastest of all, and the Department does not hold with
moving.

In the Basement, the *Lost-Key Ledger* door is in the Workshop. Without Zig the lights stay off.

No re-roll taken. The dice said: Zig, the night porter's lost-key ledger, and a minor bureaucrat. I was
delighted with all three. I have always wanted to be a minor bureaucrat, briefly.
