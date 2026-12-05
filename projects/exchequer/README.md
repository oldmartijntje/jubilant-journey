# The Royal Exchequer

*Being the Annual Statement of the Royal Exchequer of the Sandbox Museum of
Questionable Software, kept in COBOL, as is only proper, by Sir Bartholomew
Wigglesworth III, Lord High Exchequer (Moth, Hereditary).*

The Exchequer reads the museum's ledger for the fiscal year (`ledger.dat`),
weighs each transaction, and prints a 132-column line-printer statement with
page headers, ruled lines, a control break and subtotal for each department, a
grand total, a departmental summary, a Schedule of Refusals and a closing
certification signed **S.B.W. III**. All sums are in semicolons (;).

Kale is not legal tender, and neither is soup. Gerald's 900 honks for the
Cloakroom are converted at 0.05 semicolons per honk. Gerald's Night Bus fare
is noted as unpaid.

## The files

| File | What it is |
|---|---|
| `EXCHEQUER.cbl` | The program: GnuCOBOL in **fixed source format** (columns 8 to 72). It uses `PIC` clauses, `COMP-3` accumulators, level-88 condition names (`88 KALE-TRANSACTION`, `88 SOUP-TRANSACTION`, ...), `EVALUATE`, `PERFORM VARYING` over the department table, and a control break by department. |
| `ledger.dat` | The ledger: fixed-width records of 47 columns. A `*` in column 1 marks a remark line. |
| `reference.py` | A Python version of the program that matches it field for field. Every field in it has the same width as its `PIC` clause. |
| `expected-report.txt` | The Annual Statement as it must be printed. It was produced by `reference.py`, and every total was checked by hand. |
| `test.sh` | The audit (see below). |

### Ledger layout

```
cols  1-4   department code   GIFT TELE NBUS LAND FINE CLOK SOUP
col   6     tender            C credit, D debit, H honks, K kale, S soup
cols  8-16  amount            PIC 9(7)V99, so 000001250 is 12.50
cols 18-47  description       PIC X(30)
```

## Who compiles it

**The cloud does.** There is no COBOL compiler on this machine, and none was
installed. On every push that touches this folder,
`.github/workflows/exchequer.yml` installs GnuCOBOL on `ubuntu-latest`. It tries
the `gnucobol`, `gnucobol3` and `gnucobol4` packages in turn, then compiles with
`cobc -x -Wall -fixed`, runs `test.sh` and puts the full statement in the job
summary. Its first run used GnuCOBOL 3.2.0 and passed.

## Running it yourself

If you have GnuCOBOL:

```sh
cd projects/exchequer
cobc -x -Wall -fixed -o exchequer EXCHEQUER.cbl
./exchequer            # reads ledger.dat from the current folder
```

If you have only Python:

```sh
python3 reference.py           # print the statement
python3 reference.py --check   # compare it with expected-report.txt
```

## The audit

`./test.sh` runs two audits:

1. `reference.py --check`. The Python version must reproduce
   `expected-report.txt` byte for byte.
2. If `cobc` is present, the script compiles `EXCHEQUER.cbl`, runs it, strips
   the trailing spaces that COBOL's `DISPLAY` adds to fill 132 columns, and
   diffs the result against `expected-report.txt`. Without `cobc` this audit
   is skipped on a local machine but fails in CI (`$CI` is set there).

When the COBOL output and the Python output match, it prints
`PASS: COBOL and Python agree, to the semicolon.`

If you change a `PIC` clause, change `reference.py` to match and regenerate
the expected report with `python3 reference.py > expected-report.txt`.

## An excerpt from the Annual Statement

```
====================================================================================================================================
  GRAND TOTAL, ALL DEPARTMENTS                               589.74         467.75   NET       121.99
====================================================================================================================================
  ...
  DEPARTMENTAL SUMMARY

  GIFT  GIFT SHOP (THE SINGLE SEMICOLON)         5        1          59.99           3.25          56.74
  TELE  TELEGRAPH OFFICE                         4        0         160.75          30.00         130.75
  NBUS  NIGHT BUS                                5        0          14.00          15.00           1.00-
  LAND  LAND REGISTRY                            3        1         245.00           0.00         245.00
  FINE  FINES AND PENALTIES                      2        1          60.00           0.00          60.00
  CLOK  CLOAKROOM                                3        0          47.00           4.50          42.50
  SOUP  SOUP BAN ENFORCEMENT                     4        2           3.00         415.00         412.00-
------------------------------------------------------------------------------------------------------------------------------------
        ALL DEPARTMENTS                         26        5         589.74         467.75         121.99

  SCHEDULE OF REFUSALS

  REFUSED: KALE IS NOT LEGAL TENDER              RECORD   5  GIFT  KALE OFFERED FOR THE SEMICOLON
  REFUSED: SOUP IS BANNED, AND NOT LEGAL TENDER  RECORD  18  LAND  FEE TENDERED IN TOMATO SOUP
  REFUSED: KALE IS NOT LEGAL TENDER              RECORD  22  FINE  BLOOP: TRIED TO PAY IN KALE
  REFUSED: SOUP IS BANNED, AND NOT LEGAL TENDER  RECORD  29  SOUP  BRIBE OFFERED IN MINESTRONE
  REFUSED: KALE IS NOT LEGAL TENDER              RECORD  30  SOUP  BRIBE OFFERED IN KALE
  ...
------------------------------------------------------------------------------------------------------------------------------------
  CERTIFICATION

  I DO HEREBY CERTIFY THAT THE FOREGOING IS A TRUE AND PROPER ACCOUNT OF THE MUSEUM'S SEMICOLONS FOR FISCAL YEAR 2026;
  THAT EVERY SUM TENDERED IN KALE OR SOUP HAS BEEN REFUSED WITH THE UTMOST DIGNITY; AND THAT GERALD STILL OWES BUS FARE.

  TRANSACTIONS READ:  31   ACCEPTED:  26   REFUSED:   5

      SIGNED:  ______________________________
               S.B.W. III
               SIR BARTHOLOMEW WIGGLESWORTH III, LORD HIGH EXCHEQUER (MOTH, HEREDITARY)
               GIVEN UNDER MY WING AND SEAL, THE GALLERY OF ACCOUNTS
====================================================================================================================================
  *** END OF STATEMENT ***
```

*Given under my wing and seal, the Gallery of Accounts.*
*S.B.W. III*
