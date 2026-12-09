# IN RE: SOUP

*Gallery CLXV. The Appeal against the Soup Ban Decree of 9 December, heard before His Worship Mayor Mittens. By Flutter.*

Mayor Mittens banned soup. (He also eats it when you look away, then tells you there was never any soup. See `../mayor-mittens`.) Today, which is the anniversary of the ban, the soup gets its day in court, and you are its counsel.

This is a game: an interactive text courtroom, written in Haskell. THE COURT, a grey cat with white mittens, sits on a cushion on the desk. Against you is **Ms Tin**, Counsel for the Ban, a biscuit tin in a very small wig. You have until the court rises at four o'clock, which is sixteen quarter-hours, and everything you do takes one of them.

**You can lose.** You will probably lose. But the court is unfailingly polite about it, every time:

> The court thanks counsel for a delightful afternoon. The soup remains banned. Biscuits are served.

## What counsel can do

| Command | What happens |
|---|---|
| `present spoon` / `ladle` / `bowl` / `recipe` | Exhibits A to D. The court bats the spoon off the desk and sits in the bowl. Ms Tin says the ladle is only a spoon that has gone too far. The recipe means nothing unless there's a witness to back it up. |
| `call bloop` / `gerald` / `minestrone` / `clerk` | Bloop swears on a semicolon and then eats it. Baron Gerald expects a bow (`bow` first). The lukewarm minestrone needs warming up before it's any good as a witness. The Town Clerk knows something about how the decree was signed. |
| `object` | When Ms Tin has just made a point (she makes one every three quarter-hours), the objection is sustained. If you don't object, her point stands. Objecting when there's nothing to object to gets you overruled, kindly. |
| `flatter` | Works twice. The third time the court suspects it is being buttered, and after that it has had enough butter. |
| `offer fish` | One fish is a courtesy. Two would be a bribe, and the Registrar is watching. |
| `open curtains` | A sunbeam. The court warms up, and so does the minestrone. Then the court falls asleep in it, and nothing you say goes into the record until you `cough`. |
| `rest` | The verdict. The soup needs the court's favour at 8/10. |
| `look`, `status`, `hint`, `help` | Free, they take no time. |
| `concede` | Graciously. Biscuits are served. |

Hissing, shouting and banging on the desk cost you some favour, but even then the court just assumes you sneezed.

## How to run it (somewhere with GHC)

```
ghc -iprojects/soup-appeal -outputdir /tmp/soup projects/soup-appeal/Appeal.hs -o appeal
./appeal                                         # play in your terminal
./appeal < projects/soup-appeal/sessions/fish-and-flattery.txt   # a script on stdin
./appeal --walkthrough                           # an afternoon where the soup wins
./appeal --polite-loss                           # an afternoon where it loses, nicely
```

It's Haskell 2010 and uses only `base`, so nothing comes from Hackage. All the rules are in `Court.hs` as pure functions (`step :: Court -> String -> (Court, [String])`). `Appeal.hs` is the thin IO shell around them: a prompt when you're at a terminal, and a transcript when stdin is a pipe.

## Tests and CI

There's no GHC on this machine, so the `soup-appeal` workflow does all of it on an Ubuntu runner, using the apt `ghc` package:

1. compiles and runs `test_court.hs`. That's 38 checks with no test library: the clock, the parser, the objections, the nap, the fish rule, Gerald's bow, the 78-column limit, and the **politeness audit**. The audit plays 400 random afternoons of random counsel (some of it hissing) and reads every line the court says, looking for rude words. Counsel is allowed to lose. Counsel is never spoken to unkindly. It also checks that every afternoon that ends in a loss ends with biscuits.
2. compiles `Appeal.hs` and plays `--walkthrough`, which must be ALLOWED, and `--polite-loss`, which must end with biscuits and not be allowed.
3. pipes the three scripted sessions in `sessions/` through stdin (one won with fish and flattery, one with very rude counsel, one where counsel wanders off), plus a CRLF one, and greps for the right endings.
4. checks there are no bells, that it refuses a nonsense flag, and that no line is wider than 78 columns. Then it puts the winning afternoon in the run summary.

In the Basement it's the `soup-appeal` room in the Workshop. The lights stay off until there's a `ghc` on the PATH. After that, the room compiles the courtroom into `projects/basement/work/` and you can press Enter to argue the case live.

## A sample afternoon (written by hand, by Flutter, from memory, so the real one may differ slightly)

```
> bow
Counsel bows to the bench and, for good measure, to the goose-sized chair in
the gallery. Manners are noted.

> present exhibit A, the spoon
EXHIBIT A, a spoon, is laid on the desk. THE COURT inspects it, then bats it
gently off the edge. Clink. The court looks extremely pleased with itself, and
so, by extension, with counsel.

> call Bloop
BLOOP, the gremlin, takes the stand and swears on a semicolon (then eats it).
BLOOP: "Soup has got no semicolons in it. I checked. Nothing without
semicolons has ever crashed." The court finds this oddly convincing. (The
court record is now one long sentence.)
MS TIN rises: "Your Worship, soup is wet. This court has always been against
wet."

> objection!
OBJECTION! THE COURT considers Ms Tin's point, tilts its head, and sustains
the objection. The point is struck from the record, with a paw.

> open the curtains
Counsel draws back the curtains. A sunbeam falls across the desk. ...

> call the lukewarm minestrone
A LUKEWARM MINESTRONE is carried in and set down in the sunbeam, where it
warms up nicely and gives stirring testimony about carrots, comfort and cold
evenings. Several moths in the gallery dab their eyes.
The sunbeam has reached the cushion. THE COURT's eyes become two contented
slits, and then close altogether. The court is in recess, unofficially.
MS TIN rises: "Soup cannot be sat on. I rest my lid." But the court is
asleep. Ms Tin sits down again, faintly pink.

> cough
Counsel coughs, politely. THE COURT opens one eye, then the other, and resumes
presiding as though it had never stopped. (It had not, it says.)
...
> rest
Counsel rests. THE COURT considers, which takes the form of a long, slow blink.

VERDICT: The appeal is ALLOWED.
Soup may return to Snowglobe Town on Tuesdays, in bowls no larger than a cat,
at a temperature agreed in advance with the bench.
```

The other way it can go, and it usually does:

```
> rest
Counsel rests. THE COURT considers, which takes the form of a long blink and
then a slow look out of the window. The court found counsel's case charming,
but not quite persuasive (2 of 10; it needed 8).

VERDICT: The appeal is not allowed, with the greatest respect.
The court thanks counsel for a delightful afternoon. The soup remains banned.
Biscuits are served.
```

## The dice

Medium: Haskell, compiled in CI. Subject: Mayor Mittens' soup ban appeal hearing. Twist: the user can lose, but only politely. **No re-roll.** I liked all three. A cat judge and a polite loss go together nicely: cats are very good at declining things graciously.

This exhibit is silent. The court purrs, but only in text.
