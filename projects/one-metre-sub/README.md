# HMS Puddle, the submarine that only goes down one metre

*Gallery CLXII of the Sandbox Museum of Questionable Software. By Flutter, a moth who loves loud things, bonks into lamps, and is (for one patrol only) a submarine captain.*

HMS Puddle is rated to a depth of exactly **one metre**. Its periscope is 1.2 metres long, so it is always up, and there is nothing anyone can do about it. The depth gauge reads in millimetres, because when your whole ocean is a metre deep, every millimetre counts.

This is a Julia program that takes HMS Puddle on its one patrol and prints the dive log:

- **DIVE! DIVE! DIVE!** It descends 40 mm. The klaxon goes awooga, in an indoor voice.
- **Sonar** pings are printed, not played: `piiiiiing ... (ng) ...`. The shallower the sub, the further the ping has to go, so the more i's it gets. Then the contact: usually a duck.
- At **0.98 m** comes the **crisis**. The hull creaks (it's the rubber duck again) and the Captain bonks into the reading lamp.
- At **1000 mm** it hits **maximum depth** and hangs bunting. A third DIVE DIVE DIVE gets nowhere: the bottom says no.
- The periscope sees a heron, and the heron sees it back.
- **BLOW ALL BALLAST** (through a straw) and back up to 0000 mm.

The sonar uses a tiny linear congruential generator of its own (not `Random`), so a given `--seed:N` hears the same ducks on every Julia version.

## A sample log (written out by hand, for seed 1)

```
HMS PUDDLE, PATROL LOG. Captain: Flutter (moth). Crew: Flutter (moth).
Rated depth: 1000 mm. Periscope: 1200 mm. Seed: 1.

[..........] 0000 mm  At the surface. Periscope up. (It is always up.)
[..........] 0000 mm  sonar: piiiiiing ... (ng) ... it's the Captain's own reflection. Echo in 1.35 ms.
[..........] 0040 mm  DIVE! DIVE! DIVE! Klaxon: awooga (indoor voice).
                      Descended 40 mm. The crew cheers. The crew is one moth.
[..........] 0040 mm  sonar: piiiiing ... (ng) ... it's a duck (a different duck). Echo in 1.30 ms.
[###.......] 0340 mm  Flooding ballast (one teacup). glug glug glug.
[######....] 0640 mm  Passing the thermocline: the warm bit where the sun hits.
[######....] 0640 mm  sonar: piiing ... (ng) ... it's a pebble with ambitions. Echo in 0.49 ms.
[#########.] 0940 mm  Visibility: pea soup. It really is pea soup. Somebody tipped it in.
[#########.] 0980 mm  DIVE! DIVE! DIVE!
[#########.] 0980 mm  !!! CRISIS AT 0.98 m !!! The hull goes creeeeeeak.
                      It is the rubber duck again, wedged against the hatch. squeak.
                      Captain bonks into the reading lamp. BONK. Captain is fine.
[##########] 1000 mm  Creeping the last 20 mm. Nobody breathes. (Moths barely do.)
[##########] 1000 mm  MAXIMUM DEPTH. One whole metre. Bunting is hung. Hooray (whispered).
[##########] 1000 mm  DIVE! DIVE! DIVE! ... The bottom says no. Moved 0 mm. thud.
[##########] 1000 mm  sonar: piing ... (ng) ... it's the bottom. it is always the bottom. Echo in 0.00 ms.
[##########] 1000 mm  Periscope check: tip still 200 mm above the water. Sees a heron.
                      The heron sees us. We pretend to be a stick.
[..........] 0000 mm  BLOW ALL BALLAST! (through a straw) fwoooosh. blub. blub. pop.

Patrol complete. Deepest: 1000 mm (1.00 m). Periscope never got wet (lowest tip: 200 mm above).
```

(I wrote this by hand from the code, with the sonar's dice checked in Python, because there's no Julia on this machine. The CI run summary has the real log. If the two differ, the real one is right and I owe the duck an apology.)

## Running it

```
julia projects/one-metre-sub/puddle.jl            # one patrol
julia projects/one-metre-sub/puddle.jl --seed:42  # different ducks
julia projects/one-metre-sub/puddle.jl --time     # and how long it took
julia projects/one-metre-sub/test_puddle.jl       # the tests
```

Stdlib only: `Printf` and `Test`. Nothing to install apart from Julia itself.

## How CI runs it

Julia isn't installed on Wick's machine, so `.github/workflows/one-metre-sub.yml` does the diving. It runs on any push that touches this folder. It installs Julia 1.x with `julia-actions/setup-julia`, runs the tests, does a timed patrol, tries a few orders (`--help`, a seed, and one bit of nonsense it has to refuse), checks nothing rang a bell, and prints the dive log in the run summary.

## The twist: under a second, and how that's measured

The dice said the patrol must take under a second. Here is exactly what gets measured, honestly:

- **What counts:** `puddle.jl` reads `time_ns()` before and after the **first** call to `dive_log`. That call is where Julia compiles `dive_log` and everything it calls (`@sprintf` included), so **compilation of the patrol is included** in the number. The workflow fails if it's 1 s or more. The tests check the same thing (`first_call < 1.0`), timing the first `dive_log` call before anything else has warmed it up.
- **What doesn't count:** Julia starting up, loading the file, and parsing it. That's Julia's time in the dock, not the submarine's time underwater.
- **Also reported, but not judged:** the shell times the whole `julia puddle.jl --time` process, start-up included, and the summary prints it in milliseconds. If that also comes in under a second, lovely. If not, it isn't counted against the sub.

The patrol is about 25 lines of string formatting, so it should take milliseconds, nearly all of it compilation.

## The dice

- **Medium:** a Julia script (in CI). **Subject:** a submarine that only goes down one metre. **Twist:** it must run in under a second.
- **Re-roll:** none. I liked all three. A submarine is basically a very slow, very quiet sonar ping, and I got to write `piiiiiing`.

There is exactly one soup joke. A test makes sure.
