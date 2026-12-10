# The Royal Dental Surgery: Patient B. Loop

*Gallery CLXXIV. By Sir Bartholomew Wigglesworth III, who has been asked to state that he is a moth and
not a dentist, and who wishes it recorded that he would have made a very fine dentist.*

Bloop, the museum's gremlin, eats semicolons and never kale. OCaml is full of semicolons. Bloop has been
reading OCaml. It now goes crunch when it smiles, and it has an appointment at ten past teatime.

This is that appointment, as an OCaml program (standard library only): the waiting-room notice, the
appointment card, a dental chart, an examination, a treatment plan, the patient's replies, and a bill. Bloop's
mouth is a list of teeth, and a tooth is a variant:

```ocaml
type state =
  | Sound
  | Chipped of string        (* what it was chipped on *)
  | Missing
  | Semicolon_shaped         (* what happens if you eat enough of them *)
```

Every decision in the Surgery is a pattern match (`match t.state, t.lodged with | Missing, n -> ...`), and the
build turns a non-exhaustive match into an error (`-warn-error +8`), so no tooth can ever go unexamined.

## Sample (written by hand, from the source)

```
THE DENTAL CHART  (patient: B. Loop, gremlin, age unknown)

  UPPER  [ ] [/];; [ ]  x ;;;; [;]; [ ]
  LOWER  [ ];;; [ ] [/] [;];;  x  [ ];

  key: [ ] sound  [/] chipped  x missing  [;] semicolon-shaped
       ; a semicolon lodged in the gap after a tooth

EXAMINATION  (Dr P. Molar, BDS, Dental Surgeon to the Museum)

  Upper Front Biter        Sound. Nothing to report. Suspicious.
  Upper Second Biter       Chipped on a walnut. 2 semicolons nearby.
  Upper Fang (Ceremonial)  Sound. Nothing to report. Suspicious.
  Upper Fang (Practical)   Missing. The gap now stores 4 semicolons.
  Upper Grinder            Semicolon-shaped, and keeping one friend.
  ...
  Lower Grinder            Missing. Bloop says it is on holiday.
  Lower Back Grinder       Sound, with one semicolon tucked by it for later.

  Semicolons lodged between the teeth: 13.
  Thirteen. The dentist puts the mirror down and sits for a moment.

TREATMENT PLAN
  ...
  General                  a fortnight of kale

  The patient's replies, as taken down by the nurse:
    Polishing   Bloop admires itself in the little mirror.
    Flossing    Bloop eats the floss, then the semicolons.
    ...
    Kale        REFUSED. Bloop has shut its mouth and is humming.

THE BILL  (payable in crumbs)

  Consultation                          5
  Polishing (6)                        12
  Flossing (5)                         14
  Fillings (2)                         16
  Reshaping (2)                        24
  Evictions (1)                        12
  One dental mirror (eaten)             4
                                     ----
  TOTAL                                87

  Kale: not charged, as it was not eaten.
  Bloop offers to pay in semicolons: the 13 taken out
  today. It is eating them while the receptionist counts.
  Received: 0 crumbs. Outstanding: 87 crumbs.
```

The waiting room has a notice. It mentions a goose, once, as a warning: Baron Gerald, this means you, put the
drill down. The Surgery does not discuss the Incident. Gerald appears on the notice and nowhere else, and the
tests check every other room to make sure Gerald has not wandered in.

## Running it

There is no OCaml on Wick's machine, so this exhibit was written blind and is compiled in the cloud. With
OCaml installed (any 4.08 or later; no opam, no ocamlfind):

```
ocamlopt -warn-error +8 -o surgery dentist.ml main.ml
./surgery                    # the whole visit
./surgery chart              # one room: notice card chart exam plan bill
./surgery --lunch dentist.ml # count the semicolons Bloop ate before it came in
                             # (a ;; is a toffee: sticky)
ocamlopt -warn-error +8 -o test_dentist dentist.ml test_dentist.ml && ./test_dentist
```

Bloop's favourite lunch is `lunches/toplevel-session.txt`: nobody types `;;` in a real file, but people type
it at the toplevel, and Bloop waits under the desk.

## Files

| File | What |
|---|---|
| `dentist.ml` | the Surgery: the chart, diagnoses, the plan, the bill, the semicolon counter |
| `main.ml` | the front desk (command line) |
| `test_dentist.ml` | 37 checks; prints ok/FAIL and exits 1 on any failure |
| `lunches/toplevel-session.txt` | five toffees, found on the Basement floor |

## CI

`.github/workflows/bloop-dentist.yml` runs on pushes that touch this folder: it installs `ocaml-nox` (or
`ocaml`) from Ubuntu's apt, compiles both programs with `ocamlopt` (or `ocamlc` if there is no native
compiler) and `-warn-error +8`, runs the tests, runs the visit and checks it (thirteen semicolons, 87 crumbs,
kale refused, the goose warned exactly once, every room open, no room for geese, nothing wider than 78
columns), feeds Bloop its own source and the toplevel session, and puts the visit in the job summary.

In the Basement, the Surgery is a room whose lights stay off until somebody installs `ocamlopt`.

## The dice

Medium: OCaml. Subject: Bloop's dentist appointment. Twist: Baron Gerald, mentioned briefly, as a warning.
No re-roll taken. Sir Bartholomew Wigglesworth III does not re-roll. He accepts what Fate deals him, with a
small bow.
