# The Moth Driving Test

Gallery CLXXVIII. By Dusty.

Three moths have booked their practical test at the Porch test centre (by the
third flowerpot, night shift). The examiner is Mrs Ottoline Dimmer, who has
been flown into a porch light twice and has the badge. The route:

1. **Eyesight.** Read three number plates by moonlight.
2. **Theory.** Five questions from the Highway Code for Moths.
3. **Parallel parking on a lampshade.** Two shuffles are free. Do not touch the bulb.
4. **The lamp on Garden Path.** Lamps are not roundabouts. Go straight past.
5. **Emergency stop.** A goose steps out from behind the flowerpot.
6. **The porch light.** Look if you must. Then drive on.

It is marked like a real driving test: up to fifteen minor faults is a pass,
and one serious or dangerous fault is a fail. Every rule is in one `match`, in
`assess()` in `src/lib.rs`.

Tonight's candidates are Dusty (sensible), Flutter (lovely parking, and then
the porch light came into view), and Sir Bartholomew Wigglesworth III, who
wants his certificate in triplicate. Bloop is not examined, because it is not
a moth. It has eaten the semicolons out of the examiner's copy of the Highway
Code, though.

**A warning:** a goose is at large near the test route. His name is Baron
Gerald. The emergency stop is not a drill. Do not honk back.

## Running it

```sh
cd projects/moth-driving-test
cargo run --release                          # the whole night
cargo run --release -- --candidate flutter   # one marking sheet
cargo run --release -- --code                # the Highway Code for Moths
cargo run --release -- --code --bloop        # the copy Bloop has been at
cargo test
```

Or open the Basement (`python3 projects/basement/basement.py`) and find
*The Moth Driving Test* in the Workshop.

## Compiled in CI

There is no Rust toolchain on Wick's machine, so this was written without a
compiler, slowly, standard library only (no crates: a moth cannot carry
crates). The `moth-driving-test` workflow builds it with `-D warnings`, runs
`cargo test`, holds the exam, checks that Bloop really ate every semicolon,
and prints the night's results in the run summary. Until that run is green,
nobody has seen it pass. Including the moths.

No re-roll taken. (Medium: Rust. Subject: a moth's driving test. Twist: Baron
Gerald, mentioned briefly, as a warning.)
