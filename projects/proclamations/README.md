# The Royal Proclamation Engine

*Plain modern text in, Royal Proclamations out. Written entirely in GNU sed, by Sir Bartholomew Wigglesworth III (the full name, if you please).*

```
$ echo "I want 12 biscuits by tomorrow. Please hurry, you are late." | ./proclaim.sh
HEAR YE, HEAR YE!
Be it known throughout the Sandbox, by Royal Proclamation of His Mothship:

Article I. We desire XII Biscuits by the morrow. Thou art hereby commanded to hurry, thou art late.

This Proclamation of one Article is given under Our Seal.

So let it be written; so let it be done.

By Order of His Mothship,
Sir Bartholomew Wigglesworth III
Keeper of the Lamp, Defender of the Wool, Scourge of the Porch Light
```

```sh
projects/proclamations/proclaim.sh projects/proclamations/examples/biscuit-tin.txt
echo "I'm not scared" | projects/proclamations/proclaim.sh
projects/proclamations/proclaim.sh --stage numerals <<< "Founded in 1987"   # one stage only
bash projects/proclamations/test.sh
```

## The Royal Assembly Line

`proclaim.sh` pipes the text through three sed scripts, in order. Each one also works alone with `sed -Ef`.

| Stage | Script | What it does |
|---|---|---|
| I | `decree.sed` | The Royal tongue. *I* becomes *We*, *me* becomes *Us*, *my* becomes *Our*. *You are* becomes *thou art*, *your* becomes *thy* (or *thine* before a vowel), and a leftover *you* becomes *thee*. *will* becomes *shall*, *has* becomes *hath*, *from now on* becomes *henceforth*, *tomorrow* becomes *the morrow*, *maybe* becomes *perchance*. Contractions are expanded, since the Crown does not contract. A *please* at the start of a sentence becomes *Thou art hereby commanded to*. Computers become Thinking Engines, phones become Speaking-Trumpets, the wifi becomes the Invisible Aether, and Important Nouns (Biscuits, Lamps, Tea, the Porch Light) get Capital Letters. Dates turn into *the 3 day of December, in the Year of Our Lamp 2026*. |
| II | `numerals.sed` | Every integer from 1 to 3999 becomes a Roman numeral, **with no arithmetic at all**. See below. |
| III | `ceremony.sed` | The heralds' cry, an `Article N.` in front of every non-blank line, the Article count, and the Royal sign-off. The Article counter is the **Royal Abacus** (see below). |

## The properly absurd parts (pure sed, no arithmetic)

**numerals.sed** wraps each number in invisible markers, then
1. splits it into digits: `2|0|2|6`
2. melts each digit into tally marks: `ii||ii|iiiiii`
3. promotes each group by rank (ones `I`, tens `X`, hundreds `C`, thousands `M`): `MM||XX|IIIIII`
4. bundles: `IIIII` becomes `V`, `VIIII` becomes `IX`, `XXXX` becomes `XL`, and so on: `MMXXVI`.

It leaves alone `3.5`, `10:30`, `1,000`, `1/2`, `0` (the Romans had no zero) and anything over 3999 (the Crown has no patience). Ordinals lose their suffix: *the 3rd of May* becomes *the III of May*.

**The Royal Abacus** in `ceremony.sed` counts Articles in the hold space **in Roman numerals directly**. To add one it appends an `I` and lets the carries ripple through twelve rules:

```
IIII -> IV   IVI -> V   VIV -> IX   IXI -> X
XXXX -> XL   XLX -> L   LXL -> XC   XCX -> C
CCCC -> CD   CDC -> D   DCD -> CM   CMC -> M
```

So XLIX + I = XLIX**I**, then XL**X**, then **L**. No Arabic numeral is touched at any point.

## Samples

`examples/*.txt` are plain notices. Next to each one, `*.proclaimed` holds what the Engine makes of it:
- `biscuit-tin`: the biscuit tin situation
- `porch-light`: about flying into the porch light (47 times this week)
- `meeting-notes`: Royal Council, 10:30 the morrow, bring thy Thinking Engine
- `boo`: the human said "BOO! hihi". His Mothship was NOT startled.

## Tests

`bash test.sh` checks:
- `numerals.sed` against a plain-bash Roman reference for all of 1..3999, both one per line and seven per line
- the Royal Abacus up to 500 Articles
- the numbers that must stay as they are
- the Royal We, thee/thou, commands, dates and BOO
- that every sample's output matches its `.proclaimed` file exactly

GNU sed is required (`-E`, `\b`, `\u`, `I`, `\xHH`).
