# Form HONK-One: Baron Gerald's Self-Assessment Return (Gallery CLXX)

*Issued, received, queried and catalogued by Sir Bartholomew Wigglesworth III, Collector of
Crumbs and Keeper of the Ledger, the Royal Revenue of the Sandbox Museum. Typeset in LaTeX.*

Baron Gerald, the museum's goose, has been asked to file a tax return. He has filed it under
protest, in a furious hand, in red. This gallery is that return, Form HONK-One, for the Tax
Year Two Thousand and Twenty-Six, followed by the Revenue's letter querying the pond.

**Every number in it is written in words.** Every amount, every box, every date, and the page
numbers too ("Page One of", and the page count, by way of a little `\ifcase` macro and a label on the last
page). The Revenue does not accept numerals. Neither, it turns out, does Gerald, though for
different reasons.

## What's on the form

| Part | What the Baron declared |
|---|---|
| Part One, About You | Baron Gerald (of the Pond). Occupation: Baron, professional glarer, collector of bread. Are you a goose? Yes. Has anyone checked? *THEY WOULD NOT DARE.* |
| Part Two, Income | Box One: bread from tourists, **Forty-One** slices. Crusts from beneath the benches, a croissant (*It was a GIFT.*), and a biscuit from Bloop (*There was no biscuit.*). Total: Forty-Nine. |
| Part Three, Expenses | Box Six: **one pond, maintenance of** (reeds tended, ripples installed, one duck evicted), Twenty slices. Ducks (theft), beak wear, one ceremonial bow tie. |
| Part Four, Deductions | Time spent glaring, at the statutory rate of one slice per thirty hours: at tourists, at the porch light, at the Revenue (*ONGOING.*). |
| Part Five, the Calculation | Taxable bread: Five slices. Tax at the Goose Rate (one slice in five): **One**. Amount the Baron proposes to pay: **Nought**. *HONK.* |
| Part Six, Declaration | Signed with a footprint (left foot, in pond mud). Witnessed by Bloop, who did not want to. |
| The letter | Sir Bartholomew queries Box Six: the pond is the museum's, the ripples are the wind's, and evicting a duck is a hobby. Receipts within fourteen days. A slice of bread is enclosed, as a gesture of goodwill. It is not deductible. |

The Baron's reply is included. It is one word.

## How it is typeset

There is no TeX on this machine, so the form was written blind and the cloud typesets it:
`.github/workflows/goose-tax-return.yml` runs on every push that touches this folder.

1. **The clerk inspects the .tex** (stdlib Python, no TeX): `python3 -m unittest test_honk.py`
   and `python3 honk.py --check`. No digit may appear anywhere in the file except as a length
   (`22mm`, `0.4pt`) or LaTeX's own plumbing (`#1`, a macro's `[3]`). No `\today`, `\arabic`,
   `\the` or numbered lists. The twenty boxes must be in order, and the sums must add up,
   worked out from the words (`honk.words_to_number("Forty-Nine")`).
2. **pdflatex typesets it** from `texlive-latex-base` and `texlive-latex-recommended`
   (packages: geometry, fancyhdr, array, tabularx, xcolor with `dvipsnames`, amssymb). It runs
   with `-halt-on-error`, a second time for the page count, and the job fails on any LaTeX
   error or undefined reference.
3. **pdftotext reads the PDF back** (`poppler-utils`), and the job fails if a single digit
   made it onto the page.
4. The PDF is filed as the **form-honk-one** workflow artifact, and the first page appears in
   the run summary.

## Read it here

```sh
python3 projects/goose-tax-return/honk.py           # the return, read aloud box by box
python3 projects/goose-tax-return/honk.py --letter  # the Revenue's letter about the pond
python3 projects/goose-tax-return/honk.py --check   # the clerk's inspection
python3 -m unittest projects/goose-tax-return/test_honk.py
```

The clerk speaks only in words too (a test checks this). Down in the Basement, the Court Below
Stairs has a room where the return is read aloud.

## The dice

Medium: a LaTeX document. Subject: Gerald the goose's tax return. Twist: all numbers written
as words. **No re-roll taken.** One does not re-roll a tax return. One files it.

*By Sir Bartholomew Wigglesworth III.*
