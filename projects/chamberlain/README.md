# chamberlain 🎩

The Lord Chamberlain inspects the manners of every file presented at Court, and judges code
formatting by the standards of a royal banquet. Zero dependencies. Read-only.

```sh
node projects/chamberlain/chamberlain.mjs            # the Levee: the whole Court, judged
node projects/chamberlain/chamberlain.mjs <file>     # present one file at Court (--all for every incident)
node projects/chamberlain/chamberlain.mjs seating    # the seating plan for the State Banquet
node projects/chamberlain/chamberlain.mjs banquet [1-8|all]  # review the Seating Plan's solutions guest by guest, then banish them all
node projects/chamberlain/chamberlain.mjs manners    # the Book of Manners
node projects/chamberlain/chamberlain.mjs --no-color # for guests in mourning
```

`banquet` loads `projects/seating-plan/engine.js` read-only (in a `vm` sandbox, so the game is untouched),
brute-forces a valid seating, and reviews each guest with their rules ticked off. Even a perfect
seating has faults. The banquet, Chamberlain included, ends in the scullery.

## The Book of Manners (abridged)

| breach | what it actually is |
|---|---|
| An unbuttoned waistcoat | trailing whitespace |
| Monologuing at dinner | lines over 140 characters |
| Shouting across the banqueting hall | `console.log` / `print` (CLI tools with a shebang are excused: heralds by trade) |
| An unanswered RSVP | TO-DO / FIX-ME / X-X-X |
| Undue familiarity | `==` instead of `===` |
| Archaic forms of address | `var` |
| Bowing too low | indentation deeper than 24 columns |
| Pulling rank | `!important` |
| Consorting with sorcerers | `eval(` / `new Function(` |
| Coarse language | "hack", "ugly", "wtf" in comments |
| Leaving without bidding farewell | no newline at end of file |
| Foreign customs | CRLF line endings |
| Overstaying one's welcome | over 600 lines |
| Mismatched gloves | tabs and spaces both used for indentation |

…and a few more. Files are scored in demerits per hundred lines, then sorted into five
verdicts, from *Received with the highest honours* down to *Banished to the scullery*.

It looks at git-tracked text files (code, markdown, yaml, json), skipping `dist/`, minified
files and anything over 400 KB.

## A note on the Chamberlain himself

He inspects himself if asked. He spells certain words in pieces in his own rulebook so as not
to take offence at his own regular expressions. He is nevertheless banished to the scullery for
monologuing. He goes quietly, and with excellent posture.
