# Wigglesworth & Sons, Purveyors of the Middle (Gallery CLXIII)

*By Royal Warrant, est. 1871. Composed by Sir Bartholomew Wigglesworth III, in Kotlin,
and baked in the cloud, because this machine has no kotlinc.*

Wigglesworth & Sons sells the middle of bread. Only the middle. The sourdough's open,
tangy crumb; the white cloud from the equator of a bloomer; a thin seam of baguette crumb,
mined by tunnel. The middle of a crumpet is a hole (several, in fact), and so is the middle
of a bagel; both are complimentary. Toast is not served. Toast is bread that has made its
choice.

The crusts are not sold. The crusts are *kept*, in the back room, as they have been since
1871. Nobody goes in there.

```
kotlinc Bakery.kt Tests.kt -include-runtime -d bakery.jar
java -cp bakery.jar BakeryKt                 # a day at the counter, with the regulars
java -cp bakery.jar BakeryKt menu            # weights and prices
java -cp bakery.jar BakeryKt order the middle of a rye please
java -cp bakery.jar TestsKt                  # the Inspectorate of Middles
./test.sh                                    # all of the above, as CI runs it
```

Money is in shillings and pence (12d to the shilling, 20s to the pound), as the Warrant
requires. Weights are in grams. Nothing is lost: every loaf is exactly its middle plus its
crust, and the Inspectorate checks that the day's middles and crusts add back up to the
day's loaves. Every line is plain ASCII and fits in 80 columns.

## A day at the counter (written out by hand, by Sir Bartholomew Wigglesworth III)

```
----------------------------------------------------------------
                      WIGGLESWORTH & SONS
                    Purveyors of the Middle
                 By Royal Warrant, est. 1871
        "We take the crust off so you don't have to."
----------------------------------------------------------------

Dusty: "The middle of a sourdough, please"
  the middle of a Sourdough       540 g   4s 1d
      (the open, tangy crumb, holes and all)
  "And thank you for the please."

Flutter: "the middle of a crumpet"
  the middle of a Crumpet           0 g   complimentary
      (a hole (several, in fact). The crust, 60 g, goes to the back room.)

Baron Gerald: "baguette baguette baguette"
  ...

A duck: "crust"
  "We do not SELL crusts." A pause. "We keep them."
  (Sir Bartholomew Wigglesworth III glances, very briefly, at the back room.)

A man from the Council: "toast"
  "Toast?" Sir Bartholomew Wigglesworth III does not raise his voice.
  "Toast is bread that has made its choice. Good day."

----------------------------------------------------------------
  Middles sold today:       1750 g
  Crusts to the back room:  1220 g
  Takings:                  14s 8d
----------------------------------------------------------------
  The shop closes. The middles have gone home in paper bags.
  In the back room, 1220 g of crusts settle onto the pile,
  which is 41,872 kg now. Nobody goes in there.

                            THE END
         (of the day, that is. We do not sell the end.)
```

There is only one ending. Sir Bartholomew Wigglesworth III is quite firm about this, and
would thank you not to ask what is in the back room. (The Inspectorate's report does
mention a second ending, in passing. The Inspectorate has been spoken to.)

## How it was rolled

Wick's dice (the Stack Randomiser) gave:

- **MEDIUM:** a Kotlin script, run in a GitHub workflow (Kotlin is not installed here)
- **SUBJECT:** a bakery that only sells the middle of bread
- **TWIST:** it must have a hidden second ending

No re-roll. A gentleman does not send back a loaf. Kotlin it is: a small `.kt` compiled
with `kotlinc`, stdlib only, written very carefully, since it could not be tasted before
serving.

## Where to see it run

`.github/workflows/bread-middle.yml` sets up a Temurin 17 JDK with `actions/setup-java`,
downloads the official `kotlin-compiler-2.0.21.zip` from the JetBrains release page, runs
`test.sh` (compile, the Inspectorate, every command once with a quiet stderr), then prints
a day at the shop and the menu in the run's summary. If `kotlinc` is ever installed, the
Basement has a room for it (The Workshop: compiled while you wait); until then its lights
stay off.

## Files

- `Bakery.kt`: the shop, the menu, the orders, the ending(s), and `main`
- `Tests.kt`: the Inspectorate of Middles, plain assertions, exits 1 on any failure
- `test.sh`: what CI runs (skips politely where there is no kotlinc)
