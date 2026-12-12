# The Embassy of the Sovereign Republic of the Windowsill (Gallery CLXXIX)

Gallery CLXXIX. By Sir Bartholomew Wigglesworth III.

*A Diplomatic Dossier, typeset in LaTeX. Registered by Sir Bartholomew Wigglesworth III,
Registrar of Treaties (seconded from the museum), who read it twice, and noticed.*

The houseplants on the kitchen windowsill have declared independence. They are now the
Sovereign Republic of the Windowsill: one sill (south-facing), fourteen citizens in pots, one
saucer of standing water (disputed), and a view of the car park. Recognised by no other state,
and by one cat. This gallery is their Embassy's Diplomatic Dossier.

**It rhymes where it should not.** The Note Verbale, the credentials and the Register of Asylum
are in the plainest diplomatic prose the Protocol Office could manage. But the Treaty's eight
Articles were drafted by the Cultural Attaché (a peace lily), and every one of them is a rhyming
couplet in full legal dress. So are the questions on the visa form. So is the Index. So is one
footnote, which apologises for not being in prose, in rhyme. Article Eight declares that any
rhyme found in the Treaty is a clerical error, regretted on both sides. It rhymes.

## What's in the Dossier

| Section | What it says |
|---|---|
| Note Verbale | The Embassy presents its compliments to the Mayor's Office, and the assurances of its highest consideration, and of its leaves. One footnote (rhymes: *trade* / *shade*). |
| Credentials | Her Excellency Monstera Deliciosa (a Swiss cheese plant) presents her Letters of Credence to Mayor Mittens, who sniffs them, sits on them and walks away, which is how cats accept credentials. The holes are protocol. She is not a cheese. |
| Treaty concerning the Rights to Sunlight | Eight Articles, with the Kitchen: sunlight defined (*right* / *light*), apportioned by a quarter turn every Sunday, curtains, watering (never from the teapot, nor near *gin*), diplomatic immunity for earthworms, geese (Baron Gerald is persona non grata, and his apology bread is returned under a *lid*), semicolons (counted, in *ink*, because of Bloop, who will only *wink*). Signed for the Kitchen by Toastimus I (Gallery CLXXIII), in crumbs. |
| Visa application | *Full name, as it appears on your pot* / *Are you now, or have you ever been, a shallot?* Fourteen questions, seven couplets. Applications are processed in the order in which they wilt. |
| Register of Asylum | Plants overwatered elsewhere: a maidenhair fern misted hourly by a teenager, a peace lily watered with cold coffee, a basil given six days to live, an aloe. Refused: a plastic fern from a dentist's waiting room (not a plant; composure admired), and Baron Gerald ("basically a reed"). |
| Diplomatic passport | Colonel Prickles, a cactus, Military Attaché. Height: eleven centimetres, including spines. Not to be hugged. Signature: a small puncture. |
| Index | Alphabetical, with real page numbers, and in rhyming pairs (*Gerald, a goose, and what he did to the lily* / *Grata, persona non, see Gerald (this is getting silly)*). |

## How it is typeset

There is no TeX on this machine, so the Dossier was written blind and the cloud typesets it:
`.github/workflows/houseplant-embassy.yml` runs on every push that touches this folder.

1. **The Consul inspects the .tex** (stdlib Python, no TeX): `python3 -m unittest test_consul.py`
   and `python3 consul.py --check`. The rhyming parts are marked up as `\treaty`, `\visapair`,
   `\indexpair` and `\couplet`, so the Consul can find them; every pair must rhyme (by a crude
   spelling rule, `rhyme_key("light") == "ight"`, or by the Consul's ear, which holds two
   pairs: *stares*/*stairs* and *there*/*heir*, and a test keeps it under four). There must be
   eight in the Treaty, seven in the visa form, seven in the Index and one in a footnote. Every
   `\pageref` needs a `\label`, the braces must balance, the Index must be in alphabetical order,
   and only packages from the cloud's TeX may be used.
2. **pdflatex typesets it** from `texlive-latex-base` and `texlive-latex-recommended`
   (packages: geometry, fancyhdr, array, tabularx, xcolor with `dvipsnames`, amssymb). It runs
   with `-halt-on-error`, at least twice (for "Page N of M" and the Index's page numbers), and the
   job fails on any LaTeX error or undefined reference.
3. **pdftotext reads the PDF back** (`poppler-utils`), the job fails on any `??`, and
   `python3 consul.py --verify-pdf` checks that every rhyme made it onto the page.
4. The PDF is filed as the **diplomatic-dossier** workflow artifact, and the list of rhymes
   appears in the run summary.

## Read it here

```sh
python3 projects/houseplant-embassy/consul.py            # the Dossier, read aloud
python3 projects/houseplant-embassy/consul.py --rhymes   # every place it rhymes, and should not
python3 projects/houseplant-embassy/consul.py --check    # the Consul's inspection
python3 -m unittest projects/houseplant-embassy/test_consul.py
```

Down in the Basement, the Court Below Stairs has a room where the Consul reads it aloud.

## The dice

Medium: a LaTeX document. Subject: an embassy for houseplants. Twist: it must rhyme somewhere it
shouldn't. **No re-roll taken.** One does not re-roll a treaty. One ratifies it, and then
notices.

*By Sir Bartholomew Wigglesworth III.*
