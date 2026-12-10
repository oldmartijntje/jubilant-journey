# THE ODD SOCK LENDING LIBRARY

*Gallery CLXIX. Single socks only. Est. in a laundry basket. By Flutter.*

Every house has one: a sock with no partner, kept in a drawer just in case. This is where those socks go. The Odd Sock Lending Library takes single socks, gives each one a card and a call number, and lends them out for three days at a time, to anyone with one cold foot.

It's written in standard Common Lisp. There's no Quicklisp and no libraries. The only thing it uses beyond the standard is `sb-ext`, for reading the command line and setting the exit code.

## The door

Before you go in, read the sign on the door:

```
NO GEESE BEYOND THIS POINT
(see: Baron Gerald, Incident of the Woolly Tuesday)
```

That's the only time Baron Gerald comes up. Nobody at the desk talks about the Woolly Tuesday. If you `(search 'gerald)`, the librarian just points at the door.

## The Dewey Sock-imal System

| Class | Drawer |
|---|---|
| 000 | Unclassifiable Fluff |
| 100 | Is It Even a Sock? (tubes, gloves, anything with no heel) |
| 200 | Sunday Best |
| 300 | Socks in Committees |
| 400 | Socks With Words On |
| 500 | Plain |
| 600 | Stripes |
| 700 | Argyle and Fair Isle |
| 800 | Novelty |
| 900 | Back of the Dryer |

A call number is the class, then a shelf mark, then the first three letters of the colour: `600.1 RED` is the first striped sock in the building, and it's red.

## Requests

You write your requests as Lisp forms, one or more per line:

| Request | What happens |
|---|---|
| `(catalogue)` | Every sock, its call number and where it is. |
| `(search 'argyle)` | Searches colour, pattern, foot, donor and drawer. If nothing turns up, the librarian lowers her voice and says she fears the sock has eloped via Sockr, the dating app for single socks. |
| `(card 2)` | The index card, with its box drawn round it. |
| `(borrow 2)` | Three days. Please wear it on the correct foot. |
| `(wash)` | The library does its washing, and two days pass. Overdue borrowers get a postcard. |
| `(return 2)` | On time, it goes home to its drawer. Late, it gets filed **in the wrong drawer** in the fuss: one drawer further along for every day it's late. Someone looking for something else will find it one day. |
| `(donate 'red 'stripes 'right "Rosalind")` | A new card. If the library already has the other foot of the same sock, it's a **reunion**: STOP THE PRESSES, the librarian has to sit down, and both socks retire from lending together. |
| `(newsletter)` | *The Odd Sock Gazette*: this issue's headlines, the overdue list, and the standing notice about the dryer. |
| `(quit)` | Leave quietly. |

The librarian **reads** your slips but never **evaluates** them. Each line is read with `*read-eval*` turned off, into a package of its own, and each request is matched against her list by symbol name. If you hand her `#.(anything)`, or a slip with unbalanced brackets, she tells you she can't read your handwriting.

## How to run it (somewhere with SBCL)

```
cd projects/sock-library
sbcl --script library.lisp --tour                 # Flutter's afternoon
sbcl --script library.lisp < sessions/tour.txt    # the same afternoon, read from stdin
sbcl --script library.lisp                        # type your own requests
sbcl --script test.lisp                           # the tests
```

## Tests and CI

There's no Lisp on this machine, so the `sock-library` workflow does all the work on an Ubuntu runner, using the apt `sbcl` package:

1. `test.lisp` has no test library. It's one hand-rolled `check` macro that counts passes and failures, and the script exits 1 if anything failed. The checks cover the Dewey classes and call numbers, the door (Gerald appears on it exactly once), searching, borrowing, late returns and the wrong-drawer rule (a sock is never misfiled into its own drawer), reunions, the Gazette, the reader (`#.` refused, CRLF, two requests on one line, a dotted slip), and the whole tour (no line wider than 78 columns, no bells).
2. It runs `sessions/tour.txt` on stdin, greps for the reunion, the elopement and the wrong drawer, and checks that the result is identical to `--tour`.
3. It runs `sessions/messy-afternoon.txt` (bad handwriting, a goose enquiry, a sneaky `#.(sb-ext:exit :code 3)` that must do nothing, three borrowed socks that get forgotten, and nobody says `(quit)`) and a CRLF session.
4. It checks there are no bells, no line is wider than 78 columns, and Gerald appears once. Then it puts the tour in the run summary.

In the Basement it's the `sock-library` room in the Craft Cupboard. The lights stay off there until `sbcl` is on the PATH.

## A sample afternoon

Flutter wrote this one out by hand, so the real transcript may differ slightly. To get the real one, run `--tour`.

```
THE ODD SOCK LENDING LIBRARY
Est. in a laundry basket. Gallery CLXIX. Single socks only.
On the door: NO GEESE BEYOND THIS POINT
             (see: Baron Gerald, Incident of the Woolly Tuesday)
Write your requests as forms, like (borrow 2). Try (help).

> (search 'argyle)
1 match for argyle:
  No. 2  700.1 GRE  green argyle, right foot

> (card 2)
  +----------------------------------------------+
  | 700.1 GRE           ODD SOCK LENDING LIBRARY |
  |                                              |
  | Green argyle, right foot                     |
  | Class 700: Argyle and Fair Isle              |
  | Donated by Sir Bartholomew Wigglesworth III  |
  | Very distinguished. Slightly itchy.          |
  | Status: on the shelf                         |
  | Times borrowed: 0                            |
  +----------------------------------------------+

> (borrow 2)
You borrow No. 2, green argyle, right foot.
Due back on day 4. Please wear it on the correct foot.

> (wash)
The library does its washing. Two days pass. It is now day 3.
Everything comes out very slightly pinker.

> (wash)
The library does its washing. Two days pass. It is now day 5.
Everything comes out very slightly pinker.
Reminder: No. 2 is overdue. A postcard goes to the foot concerned.

> (return 2)
No. 2 is back, 1 day late. In the fuss it is filed in the
wrong drawer: 800 Novelty.
Someone looking for something else will find it, one day.

> (search 'polka-dots)
Nothing is filed under polka-dots.
The librarian lowers her voice: we fear it has eloped via
Sockr, the dating app for single socks. They never write.

> (donate 'red 'stripes 'right "Rosalind")
STOP THE PRESSES!
The donation is red stripes, right foot.
No. 1, on the shelf since forever, is red stripes, left foot.
They look at each other across the counter. It is a REUNION.
The librarian has to sit down. The Odd Sock Gazette is told.
Both are retired from lending, together, as No. 1 and No. 9.
Thank you, Rosalind.

> (newsletter)
THE ODD SOCK GAZETTE                            No. 1, day 5
============================================================
* LATE GREEN ARGYLE SOCK TURNS UP IN 800 NOVELTY
* STOP THE PRESSES: RED STRIPES PAIR REUNITED
------------------------------------------------------------
The Library holds 7 single socks and 1 reunited pairs.
Overdue: none. Well done, everyone.
Lost: one sock. If found, it is probably behind the dryer.
The sign on the door stays up. It is there for a reason.

> (quit)
The library closes. The librarian turns the sign round.
Goodbye. Come back with one sock.
```
