# The Wigglesworth Land Registry

*Established by Sir Bartholomew Wigglesworth III, Registrar-General (Moth), K.C.W.,
Keeper of the Great Ledger. Kindly address him by his full name. All of it.*

Every room and corner of the Sandbox Museum of Questionable Software, surveyed
by moth, measured in **square moth-wings**, and entered in a real SQLite
database, with deeds, conveyances, easements, disputes and an audit log written in
ink. Who owns the Pond? Is the Lift a goose? Does sitting on a shelf and eating its
semicolons for nine months amount to adverse possession? The Registry does not
know either, but it keeps very good records of the question.

## Attending the counter

```sh
./registry.sh build                 # bind the Great Ledger (registry.db, git-ignored)
./registry.sh map                   # the Official Plan: who owns what
./registry.sh deed gerald           # Certificate of Title for a resident
./registry.sh parcel pond           # Official Search: chain of title, easements, disputes
./registry.sh disputes [all]        # the cause list
./registry.sh holders               # Roll of the Largest Landholders
./registry.sh easements             # Schedule of Easements
./registry.sh transfer caf quireworth bloop 5 crumbs [date] [note]
./registry.sh dispute sunbeam dusty "It was my nap first."
./registry.sh audit [n]             # extract from the audit log
./registry.sh sql "SELECT * FROM v_disputes_pending"
./test.sh                           # the Inspection of the Ledger (61 checks)
```

Names match case-insensitively by full name, part of a name, or (for parcels) the
three-letter code. The Registry will not guess between two candidates. Each command
builds the ledger on first use if it is missing. Everything comes out as a certificate,
signed and sealed (with a small scorch mark).

Needs `bash` and the `sqlite3` CLI (3.44 or newer, for `group_concat(... ORDER BY ...)`).

## The Official Plan

```
+---------+---------------+-------------+-----+---------------+
|wwwwwwwww|               |             |!    |qqqqqqqqqqqqqqq|
| PRC wwww| FOY           | GFT         | SEM | CAF qqqqqqqqqq|
+---------+---------------+-------+-----+-+---+-------+-------+
|vvvvvvvvv|                       |!******|***********|!      |
| CLK vvvv| GAL                   | SUN **| HAL ******| LFT   |
+---------+-----+-------+---------+-+-----+-+---------+-------+
|!              |;;;;;;;|qqqqqqqqqqq|,,,,,,,|#################|
| PND           | BUR ;;| NOK qqqqqq| LMP ,,| WIG ############|
+---------------+-------+-----------+-------+-----------------+
```
*(abridged: the real one is taller and drawn live by `./registry.sh map`)*

`w` Wick, `v` Baron Gerald, `*` Mayor Mittens, `q` Mrs Quireworth, `;` Bloop,
`,` Flutter, `#` the Registrar, blank: the Trustees. `!` marks a pending dispute.
The whole plan is drawn **in SQL**, by a recursive CTE in the view `v_map`.

## What is in the Ledger

| File | Contents |
|---|---|
| `schema.sql` | `residents`, `parcels`, `deeds`, `transfers`, `easements`, `disputes`, `audit_log`; triggers; views |
| `seed.sql` | the Museum's property history from the founding grant (2026-01-01) onward |
| `registry.sh` | the counter: builds the db and issues certificates |
| `test.sh` | builds a fresh db in a temp dir and proves that everything refuses what it should |

**Real SQL, by statute:** `STRICT` tables, foreign keys, `CHECK` constraints, a
`GENERATED ALWAYS ... STORED` area column (one plan cell = 12 sq mw), a window function
(`RANK() OVER`) for the landholders' roll, a recursive CTE for the map, and these triggers:

- **Kale is not land.** Parcels named or described as kale are refused, as is any
  payment in kale ("not legal tender, nor legal, nor tender"). Residents may not list
  kale as a favourite food (a plain `CHECK`; Bloop insisted).
- **Soup is not a land use**, by Decree No. 1 of Mayor Mittens.
- **No overlapping deeds**: one holder per parcel per day.
- **Conveyance by trigger**: inserting a transfer closes the seller's deed and opens
  the buyer's, after checking the seller actually holds the parcel and isn't selling it
  before they bought it ("This is not the Observatory").
- **History is not revised**: deeds are never deleted, closed deeds stay closed.
- **No easement over one's own carpet.**
- **Decided disputes stay decided.** Appeals may be made to the pond.
- **The audit log is written in ink**: every deed, transfer, easement, filing and
  ruling is logged by trigger, and the log refuses updates and deletions.

Views: `v_current_deeds`, `v_disputes_pending`, `v_largest_landholders`,
`v_parcel_history`, `v_easements`, `v_map`.

## Matters before the Registry

1. **Bloop v. The Trustees** (the Semicolon Shelf): adverse possession, by sitting on
   it and eating it since March. Festering 260 days and counting.
2. **Baron Gerald v. The Trustees** (the Pond): promised in his manifesto. Whether he
   won the election is itself in dispute. He holds a right of honk meanwhile.
3. **Baron Gerald v. The Trustees** (the Lift): it goes up, geese go up, therefore.
4. **Dusty v. Mayor Mittens** (the Sunbeam): prior napping rights, extinguished
   by Decree No. 7 ("This sunbeam is now municipal").

Decided: the café soup case (it was gazpacho, "a salad in a hurry"), the Bonk Dispute
(settled for one measure of lamp-oil), Gerald's claim to Bloop's Burrow (referred to the
pond; the pond has not replied), and Bloop's claim against the Registrar himself
(dismissed with dignity and a modicum of prejudice).

## A note for the record

On the evening of 5 December a person knocked upon the door of the Wigglesworth Chamber
and said "BOO! hihi". The Registrar wishes it entered in the Great Ledger that he was
**not startled in the slightest**. The scorch mark on the ceiling is older than that.

*Given under my hand and seal,*
*Sir Bartholomew Wigglesworth III*
