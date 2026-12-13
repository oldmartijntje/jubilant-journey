# The Haunted Ledger

Gallery CCXIII. By Dusty.

This is a spreadsheet, a haunted one, and every bit of it runs on regular expressions. The sheet is just
a string of text:

    THE HAUNTED LEDGER: accounts kept in this sheet since the year of the deletion
    TICKS: oooooooooooooooooooooooooooooo

    [A1:12] [B1:30] [C1:=SUM({A1},{B1})]
    [A2:7] [B2:=SUM({C1},{A2},5)] [C2:=SUM({B2},{A1987})]
    [A3:0 Lamp_5 (dark)] [B3:psst👻] [C3:=SUM({A3},{B2},{C3})]
    [A4:=SUM({B2},{C1},{A1})] [B4:=SUM()] [C4:=SUM({A4},{A3})]

[`rules.regex`](rules.regex) is an ordered list of 39 rewrite rules, one per line, written
`PATTERN ⟶ REPLACEMENT` with comments. Those rules are the whole program. [`haunt.py`](haunt.py) is the
driver, and all it does is apply the first rule that matches, once, then start again from the top. It
keeps going until nothing changes. This is a Markov algorithm. The driver has no `if` in it apart from
the usual `__main__` line, and it never mentions a sum or a ghost.

The rules work in order of priority:

- **Arithmetic.** `{A1}` is looked up by backreference, whether the cell is above it or below. Numbers in
  a `SUM` turn into unary, one digit at a time: `<I's|digits>` means the I's times ten, plus the next
  digit. The piles of I's are added by putting them together. Then they are counted back into decimal
  with a counter, `#12+:III;`, whose `+` carries leftwards through the 9s.
- **#REF!** A reference only becomes `#REF!` when no other arithmetic can happen anywhere in the
  sheet. That catches a formula that points at A1987, a cell deleted in 1987, and a formula that needs
  itself.
- **The haunting.** The rules only reach this after every formula is finished, because they come last.
  Each `o` in TICKS is one step for the ghost 👻, who drifts to the next cell in reading order and goes
  back to the first cell from the last. Every cell the ghost leaves gets a cold spot (°). A cell with
  three cold spots **whispers**: *"who deleted A1987?"*. The first time the ghost walks into a `#REF!`,
  it **rattles its chains**.

The finished ledger looks like this ([`ledger.expected`](ledger.expected)):

    [A1:12 *whispers: "who deleted A1987?"*] [B1:30°°👻] [C1:42°°]
    [A2:7°°] [B2:54°°] [C2:#REF! *rattles its chains*°°]
    [A3:0 Lamp_5 (dark) *flickers once, then nothing*°°] [B3:psst *whispers: "who deleted A1987?"*] [C3:#REF! *rattles its chains* *whispers: "who deleted A1987?"*]
    [A4:108 ...] [B4:0 ...] [C4:108 ...]
    (782 rewrites, and then nothing changed.)

## The cameo: Lamp_5

Cell A3 holds **Lamp_5**, the dark lamp from [Gallery CCVI, the Moth Council's budget meeting about
lamps](../lamp-budget/README.md). The council voted to buy it and then had 0 glimmers left for a bulb.
Its value here is 0 (glimmers). The first time the ghost visits, it *flickers once, then nothing*. A test
opens the Moth Council's Unity scene and checks that Lamp_5 is still there with its Light switched off.

## Run it

    python3 projects/haunted-spreadsheet/haunt.py                  # the ledger, then the number of rewrites
    python3 projects/haunted-spreadsheet/haunt.py --trace          # every one of the rewrites, in order
    python3 projects/haunted-spreadsheet/haunt.py my.sheet --rules rules.regex

## Test it

    python3 -m unittest discover -s projects/haunted-spreadsheet

There are 13 tests, using Python's standard library only. They check that:

- **The driver has no logic.** It is under 60 lines. It contains no `if` (except `__main__`), no
  conditional expression, no `match`, no `try` and no filtered comprehension. The only `re` function it
  calls is `compile`, and it never mentions SUM, TICKS, REF, the ghost or Lamp_5. Every non-comment line
  of `rules.regex` is a rule.
- **The sums come out right.** These include carries (99 + 1 = 100, then ten of those make 1000),
  references below the formula, chains of formulas, `SUM()` = 0, and #REF! for A1987 and for a formula
  that refers to itself.
- **The ledger rewrites to exactly the result in `ledger.expected`.**
- **The ghost's walk is deterministic.** It goes in reading order and wraps from the last cell to the
  first. It doesn't move without ticks. The chains rattle once, Lamp_5 flickers once, and three cold
  spots make a whisper.
- **The cameo is real.**

Also in the Basement, on the Little Stage.
