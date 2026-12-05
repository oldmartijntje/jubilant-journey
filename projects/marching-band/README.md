# THE MAKEFILE MARCHING BAND

**BOOM. BOOM. HONK.** The whole band is one GNU `Makefile`. Every musician
is a target, and every prerequisite means "I march behind you". Nobody
wrote down the order of the parade. **make works it out.**

```
make parade      # the band marches in dependency order, one rank at a time
make chaos       # make -j8: everyone who CAN go, GOES. the band loses the beat
make conductor   # the formation, read out of make's own rule database (make -pnq)
make tune        # every part becomes a tone, glued into build/parade.ogg (WRITTEN, NEVER PLAYED)
make encore      # for whoever keeps knocking on the door
make clean       # sweeps up the confetti
make kale        # no. (exits 1)
./test.sh        # the band inspector
```

## THE FORMATION

```
RANK 0  [gerald] [lamp]                   Gerald honks. The lamp does not march. The lamp simply IS.
RANK 1      [drum] [snare]                both behind Gerald
RANK 2          [tuba] [trombone] [piccolo]
RANK 3              [bloop] [glockenspiel]   the glockenspiel needs the tuba AND the lamp
RANK 4                  [flutter]            a moth will follow a lamp anywhere (*bonk*)
RANK 5                      [finale]         KSSSSHHHHHH
```

Each musician writes its sheet music into `build/<name>.part` (git-ignored)
and steps across the street, left foot, then right foot.

**BLOOP** marches behind the tuba and eats a semicolon out of
`build/tuba.part`. Then it puts the file's timestamp back exactly how it
was, so make never notices. Run `make parade` again: *"Nothing to be done
for 'parade'."* The band is already here.

**THE JOKE:** `make -j8` runs everyone on the same rank at once. Their left
feet and right feet interleave, the lamp starts before Gerald, and Gerald
is furious. The *order* still holds (no one marches before the musician
they follow), but the *beat* is gone.

Set `STEP=0` to march at the speed of light. Recipes start with `>`
instead of a tab, because tabs are invisible and moths can't see invisible
things.

*Conducted by Flutter. Three knocks were heard. That is an encore request in moth.*
