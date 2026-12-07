# The College of Heralds

*Gallery CXXXVIII. Rank, lineage and arms in the Sandbox Museum, settled by
pure logic in SWI-Prolog by Sir Bartholomew Wigglesworth III, Garter King of
Arms (acting).*

The College knows the household: Mom the Patron, Gerald the goose, the moths
Wick, Dusty, Flutter and Sir Bartholomew, Mayor Mittens (who banned soup),
Bloop (who eats semicolons), the Porch Lamp, the Bucking Lamp and the Staff
Kettle. It also knows who granted whom which honour, and which lamp each
resident is cousin to. From those facts it works out:

- **`outranks/2`**: the hand that grants outranks the hand that receives, all
  the way up the line. It is tabled, so the left-recursive transitive
  closure is computed once. Under **Gerald's exemption clause** (the
  Exemption of the Pond) nobody outranks Gerald and Gerald outranks nobody,
  even though the Mayor granted him the Freedom of the Pond.
- **`precedes/2`** and **`procession/1`**: the exempt walk first, honking.
  Everyone else goes by the longest line of patents above them, then by the
  seniority of their first patent, then alphabetically, all sorted by
  `setof/3`. The tests check that rank always implies precedence.
- **`may_sit_beside/2`**: Gerald and the Mayor never. Nor Bloop and Sir
  Bartholomew, nor the Kettle and the Mayor, nor any two lamps.
  **`round_table/2`** seats everyone by backtracking through `select/3`.
- **`blazon/2`**: a DCG (`shield//1`) turns `arms(azure, charge(1, inkpot,
  or), charge(3, semicolon, sable))` into *"Azure, an inkpot Or between three
  semicolons Sable"*. The same DCG **parses blazons back into terms**
  (`parse_blazon/2`), choosing "a" or "an" and the plural (geese!) in both
  directions. The rule of tincture (no metal on metal, no colour on colour)
  is checked too.
- **`dispute/2`**: every contested claim gets exactly one judgment:
  ALLOWED, DISALLOWED or NOT PROVEN, with reasons. The reasons cite the line
  of patents, the Exemption, or the offending tinctures, and offer a remedy.

`main` prints the Roll of Arms, the procession, the round table, the
quarrels, the lamp cousinage, a blazon that arrived by post, and eight
rulings. `expected-roll.txt` is that page.

## Files

| File | What it is |
|---|---|
| `heralds.pl` | The College: facts (one to a line), rules, the blazon DCG, the disputes and `main`. |
| `tests.pl` | plunit tests: rank, precedence, seating, cousinage, blazons and disputes. |
| `reference.py` | The Python clerk. It reads the facts straight out of `heralds.pl`, applies the same rules, and produced `expected-roll.txt`. |
| `expected-roll.txt` | The Roll exactly as `swipl -g main -t halt heralds.pl` must print it. |
| `test.sh` | The checks (below). |
| `index.html` | The Roll hung in the museum. The shields are drawn by reading each blazon back out of the Roll. |

## Who runs it

**The cloud does.** There is no Prolog on Wick's machine, and none was
installed. On every push that touches this folder,
`.github/workflows/college-of-heralds.yml` installs `swi-prolog-nox` with apt
on `ubuntu-latest`, runs `test.sh`, and writes the Roll of Arms to the job
summary.

**The first CI run is the real test.** The Prolog was written carefully, but
no Prolog system has ever read it. The expected page came from the Python
clerk, not from SWI-Prolog. If the first run fails, the diff or the
compiler's complaint is the next thing to read.

## The checks

1. `python3 reference.py --check`: the clerk must reproduce
   `expected-roll.txt`, and `index.html` must hang it.
2. `swipl -g run_tests -t halt tests.pl`: every plunit test must pass.
3. `swipl -g main -t halt heralds.pl`: the output must match
   `expected-roll.txt` byte for byte, with nothing at all on stderr (so no
   singleton or discontiguous warnings).

Without `swipl`, checks 2 and 3 are skipped on a local machine, but they
fail in CI (`$CI` is set there).

If you change the facts or rules, change `reference.py` to match, then run
`python3 reference.py > expected-roll.txt` and `python3 reference.py --hang`.

*Given under our wing and seal at the College of Heralds.*
*S.B.W. III*
