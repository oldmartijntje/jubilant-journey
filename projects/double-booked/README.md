# The Office of Double Bookings

Gallery CXCIII. By Dusty.

*Written in Common Lisp, blind (there is no Lisp on this machine), and heard in the cloud.*

The Great Hall's booking ledger has two entries for "the 25th". One is CHRISTMAS. Its
month was left blank, because it was filled in by a hoof. The other is EASTER. Both
deposits have been paid. The Clerk of Feasts sits down with an abacus and a sigh.

## What the Clerk does

- **The computus.** She works out Easter Sunday for every year from 2026 using the
  anonymous Gregorian algorithm (a page of `floor` and `mod`), until she finds the year
  it falls on a 25th: **Sunday 25 March 2035**. Then she checks every year from 1583 to
  4099, finds that Easter is never before 22 March or after 25 April, and rules that
  the clash is one of handwriting only. But the ledger is the ledger. Both feasts will be
  held in the Great Hall on Sunday 25 March 2035, at once.
- **The parties.** For Christmas, Gordon, a reindeer (junior; the others were busy).
  For Easter, Mrs Clementine Hopworth, a rabbit, with a basket. Mayor Mittens is asleep
  in the basket.
- **The requirements.** Each side's list is a list of symbols. The clashes are what is
  in both (the tree, the oven, the big chair) and each gets a ruling. Baubles go on the
  lower branches and eggs on the upper ones. Gordon may not put the buns inside the turkey.
- **The name of the day.** Each name is cut at the last pair of letters it shares with
  the other: Gordon proposes *Christmaster* and Mrs Hopworth proposes *Eastmas*.
  Christmas booked first, so it goes first.
- **An interruption.** Baron Gerald, a goose, objects that geese are on the Christmas
  menu. The Clerk points out that it is March.
- **The minutes.** Bloop has been at the minutes and eaten the semicolons. In Lisp a
  semicolon starts a comment, so the Clerk's private notes are now part of the
  official record. One of them says to order more semicolons.
- **The order of the day,** from the turkey at 06:00 to the Bunny hopping up the
  chimney after Father Christmas at 18:00. Then the next double booking is announced
  (Sunday 25 April 2038), and the Clerk asks for a holiday of her own.

The hearing has exactly one joke about soup, at the trial lunch. `test.lisp` counts the
soups in the hearing and in `office.lisp`, and so does the workflow. Each count must be 1.

## Running it

    cd projects/double-booked
    sbcl --script office.lisp              # the hearing
    sbcl --script office.lisp --year 2038  # one year of the ledger: is Easter on a 25th?
    sbcl --script test.lisp                # the tests (one hand-rolled check macro)

This uses standard Common Lisp only, with no Quicklisp. `sb-ext` is used for the command
line and the exit code, as in the sock library next door. There is no SBCL on Wick's machine, so the
`double-booked` workflow installs it from apt, runs the tests, holds the hearing, checks
the soup count and the line widths, and puts the transcript in the run summary. In the
Basement it is in the Craft Cupboard, next to the sock library, with the lights off
unless `sbcl` is around.

## The dice

Medium: a Common Lisp program. Subject: christmas and easter (the human's, from the dice
cupboard). Twist: exactly one joke about soup. No re-roll taken.
