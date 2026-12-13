Gallery CCXVII. By Dusty.

# The Parliament of Puddles

A one-act play in Perl that performs itself in your terminal, quietly.

It is Saturday evening, just after the rain, on the pavement outside the museum. The puddles
are in session. The Speaker is a deep puddle by the porch step. The Clerk of the House is a
sycamore leaf floating on the Speaker. The business is one motion: *that this House does not
evaporate before Tuesday.*

The Honourable Member for the Gutter moves it. The Member for the Bird Bath (the other place)
supports it from a height of three feet. The Member for the Flowerpot Saucer makes a maiden
speech. The Backbench Drizzle raises a point of order before it has quite finished landing.
Baron Gerald walks through the chamber and very quietly does not honk. When the House divides,
it divides literally: a crack in the pavement that has been waiting since 1987 splits the
Member for the Gutter in two. The north half votes aye and the south half votes no, because the
drain is quite close and it would like to see the sea.

The motion is carried. Then comes Sunday, then Monday, and on Tuesday the Clerk calls the roll.

## Watching it

    perl projects/puddle-parliament/parliament.pl          # about six minutes, at a gentle pace
    perl projects/puddle-parliament/parliament.pl --now    # all at once

Text arrives at about fifty letters a second, with a breath after each line and a longer
one between scenes. There is no bell and no flashing. Nobody shouts, not even in a division.
In a terminal the stage directions are dim and italic. They are plain when piped or when
`NO_COLOR` is set.

## How it is made

`parliament.pl` is Perl 5 with core modules only (Time::HiRes, Text::Wrap). The script itself
is written as a script below `__DATA__`:

- `speaker: Order. Order, softly.` is a speech,
- `[The rain stops.]` is a stage direction,
- lines beginning with `@` are the stage manager's cues: `@cast`, `@land`, `@divide`,
  `@motion`, `@vote`, `@tally`, `@sun`, `@roll`, `@curtain`.

Every member is a `Puddle` object with a depth in millimetres. `@divide` checks that the two
halves add up to the whole. `@sun` takes millimetres from everyone, and anyone left with none
leaves the House. The tally is counted from the votes, not written in. The stage manager
refuses to go on if a puddle speaks after it has evaporated, if a leaf tries to vote, or if
any line has a word in capitals (Roman numerals excepted) or a control character.

## Tests

    prove projects/puddle-parliament/t

- **t/01-performance.t**: the act runs to the curtain, and `--now` gives the same output every
  time. The cast list matches exactly who speaks. The guests (the goose, the cat, the moth)
  appear only in stage directions. The division is counted, and only the Speaker and the Bird
  Bath are left on Tuesday. Nobody speaks after evaporating, and the stage manager refuses
  dried puddles, voting leaves and shouting.
- **t/02-quiet.t**: there is no BEL byte and no blink code (`ESC[5m`/`ESC[6m`) in the output,
  the source or this README, and the source has no way of spelling one. Nothing is in capitals
  and there are no exclamation marks. Every line fits in 72 columns. The test also measures the
  default pace by listening to the play's own sleeps: at most sixty letters a second, at least
  half a second between lines of words, no more than a dozen lines in any ten seconds, and
  over three minutes in all.

Also performed in the Basement, on the Little Stage (with `--now`, or gently if you press Enter).
