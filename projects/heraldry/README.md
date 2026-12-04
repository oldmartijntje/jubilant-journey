# THE MUSEUM COLLEGE OF ARMS

Here visitors devise a coat of arms. Sir Bartholomew Wigglesworth III, Herald Extraordinary, then blazons it, comments on it, and grants it, sometimes under protest.

Open `index.html`. It's one file with no build step and no dependencies.

## Devising arms

- **The field:** pick one of seven tinctures (or, argent, gules, azure, vert, purpure, sable). You can divide it *per pale*, *per fess*, *per bend*, *quarterly* or *per chevron* and choose a second tincture.
- **The ordinary:** a bend, fess, chief, cross, saltire or chevron, in any tincture.
- **Charges** come from the museum bestiary: a goose (Gerald), a gremlin (Bloop), a semicolon, a bowl of soup, a tram (No. 0), a spoon, a key and a crown.
  - *Upon the field:* one to three charges, with an attitude (rampant, passant, sejant, reguardant, inverted, bendwise) and an arrangement (two and one, one and two, in fess, in pale, in bend).
  - *In chief:* one to three more. If you've chosen a chief, these sit *on* it.
- **Achievement:** supporters (two geese, a goose and a gremlin, or two gremlins) standing on a grassy compartment, a crest on a torse, and a motto on a scroll. Type your own motto or press **suggest** for some faux-Latin (HONK ERGO SUM, NON EST SOUPA, IN SOUPA VERITAS, …).
- **Surprise me, Herald** makes up a coat of arms at random. It usually obeys the rule of tincture.

## The blazon

The blazon updates as you change the design, e.g. *"Azure, a goose rampant argent, on a chief gules three semicolons or."* The superscript numbers point to the Herald's notes on what each element means ("The semicolon signifies a pause, and an appetite").

## The rule of tincture

The Herald objects, politely, to colour on colour and metal on metal ("One does not place gules upon azure, your grace"), and to charges that are the same tincture as whatever they sit on, since you can't see them. As in real heraldry, he lets charges on a divided field pass. The default arms break the rule on purpose, so you can see him object.

## Granting and the Roll of Arms

- **Grant these Arms** adds the design to the **Roll of Arms**, stored in `localStorage` (up to 40 entries), with a thumbnail. A short original trumpet flourish plays, made with Web Audio.
- Click a thumbnail to load those arms again. Click **×** to strike them from the Roll.
- **Export shield (SVG)** downloads the whole achievement as a standalone SVG file, with the blazon as its `<title>`.

## Sound

The page makes no sound until you grant arms. The **trumpet** button in the corner mutes it, and the page remembers your choice.
