# The Investiture

*Gallery CLV. A text adventure of great ceremony, in Guile Scheme.*
*By Sir Bartholomew Wigglesworth III (the full name, if you please).*

A royal summons has been pinned to the porch door. You, a moth of no
particular rank, are to be knighted tonight by Her Radiance the Porch Light,
and you must arrive in the Throne Room properly attired:

- **a sword**, lent by Baron Gerald, who will want it back;
- **a sash**, which is Mrs Quireworth's, kept behind the Quiet sign;
- **a polished semicolon**. Bloop has eaten all but one.

There are twelve rooms: the porch, the foyer, the cloakroom, the library, the
Long Gallery (do look at the portraits), the armoury, the kitchen where soup
is banned, the antechamber, the Throne Room, and below stairs the Basement
corridor, the Little Stage and the boiler room. The score is out of 100, and
ranks run from *Commoner* to *Knight of the Order of the Porch Light*.

## Playing

    guile --no-auto-compile projects/investiture/adventure.scm
    guile --no-auto-compile projects/investiture/adventure.scm --walkthrough

The first one is the live game. The second plays the winning route by itself
and prints the transcript in a few hundredths of a second, with no input.
(`--no-auto-compile` keeps Guile from writing a compiled copy to your home
cache. The game runs the same with or without it.)

The parser knows verbs and their synonyms (`x`, `pick up`, `talk to`,
`put on`, `bow before`...), nouns with adjectives (`the green lamp`,
`mrs quireworth`, `the damp book`), and asks when you are being vague:

    > examine lamp
    Which lamp do you mean, the green reading lamp or the brass desk lamp?
    > green

`save name` and `restore name` keep games in `saves/`, which git ignores.

## Accessibility

The game is plain text and nothing else. There is no colour, no sound, no
cursor tricks, and every line is wrapped to 78 columns, so it reads well in
a screen reader or a narrow terminal. `verbose` (the default) describes every
room in full each time and `brief` only on your first visit; `look` always
gives the full description. `help` lists the verbs and `hint` gives a
nudge that depends on how far you have got.

## How it is made

`world.scm` is the world, as plain Scheme data: rooms and exits (some with
conditions), objects with nouns, adjectives and properties, rules such as
`(give comma bloop #t (move semicolon kitchen) ... (score 10 bloop))`, hints,
and ranks. `adventure.scm` is the parser and the little interpreter that obeys
that data. Only Guile's own modules are used: `(ice-9 rdelim)`, SRFI-1,
SRFI-13, and SRFI-64 for the tests.

## Tests

    guile --no-auto-compile projects/investiture/test.scm

41 SRFI-64 checks: verb and noun synonyms, adjectives, disambiguation (and
abandoning it), unknown words, the rules that guard the regalia, `brief`, the
walkthrough reaching 100 with every line under 80 columns, the ranks, and a
save that round-trips the entire state. Nibbled save files are refused.

One last thing. I have been told that a patron called Mom enjoyed the
Coronation Newsreel. Madam, this one is silent too, in its way. I hope you
enjoy it.
