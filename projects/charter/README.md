# The Charter of the Museum

*Engrossed by Sir Bartholomew Wigglesworth III, Clerk of the Charter.*

Every museum of standing has a founding instrument. Until today, this one
had a Cupboard with Opinions. Here is the remedy: **the Charter of the
Sandbox Museum of Questionable Software**, typeset in the old manner with
`groff` and the **ms** macros, as befits a document of weight.

## Contents of the Instrument

- **A title page**, with abstract, and the date fixed by Charter (`.ND`).
- **The Preamble**: "We, the Residents..."
- **Seven Articles**, numbered with `.NH`, each in Sections: the Name and
  Purpose; the Officers; the Residents; the Ordering of the Night (the
  Porch Light and its Secret Curfew, the Doorbell, the Night Bus); Records
  and Proclamations (the Land Registry, the Court Circular, the Message
  Board and its new Bin, the Telegraph); Quorum; and Amendment.
- **Footnotes** (`.FS`/`.FE`), for the Clerk's asides.
- **The Schedule of Residents** (Table 1), drawn with **tbl**.
- **The Chart of Offices** (Figure 1), drawn with **pic**: the Trustees
  over the Chamberlain over everyone, and Bloop off to one side in a
  dashed ellipse, connected to nothing.
- **The Quorum formula**, set with **eqn**.
- **The Amendments**: the Soup Ban (*ratified*), the Kale Prohibition
  (*ratified*), the Right of Gerald to the Pond (*pending*).
- **Signatures and the Seal**, on a page of their own.

## Usage

    ./build.sh   # engross charter.pdf and charter.txt
    ./read.sh    # read the terminal edition (through less on a tty)
    ./test.sh    # examine the instrument

Requires `groff` (with `gropdf`) and `col`. `pdfinfo` is used by the tests
if present.

## Two Editions

The **typeset edition**, `charter.pdf`, has the drawn chart, the set
formula and the ruled signature lines. A terminal cannot draw, so in the
**terminal edition**, `charter.txt`, each typeset-only block is fenced
with `.if t` and followed by an `.if n` stand-in: the chart in box-drawing
characters, the formula inline, the signatures in a single column. Both
editions render with **no groff warnings at all** under `-ww`.

## On Reproducibility

`gropdf` writes the clock into `/CreationDate`. `build.sh` sets
`SOURCE_DATE_EPOCH` to the day of signing (2026-12-05, midnight UTC),
which `gropdf` honours, and pins `TZ` and `LC_ALL`. The printed date
comes from `.ND`, not the clock. Two builds give identical bytes, and
`test.sh` checks this by building again in a fresh copy. (On another
machine with a different groff version or fonts the bytes may differ;
on this one, they will not.)

## The Examination

`test.sh` confirms: no warnings on either device; the PDF begins `%PDF`
and has exactly six `/Type /Page` objects; Articles I to VII appear in
order and agree with their numbers, and their Sections run in sequence;
the terminal edition is free of control characters; every Resident,
exhibit and Amendment is present; and the build is reproducible.

*Given under Seal. Kale refused in all disguises.*
