# ===================================================================
#  THE MAKEFILE MARCHING BAND
#  conducted by Flutter (moth, percussion, frequent lamp collisions)
#
#  Every musician is a make target. Every prerequisite is "I march
#  behind you". make works out the parade order all by itself.
#  Give it -j8 and it lets everyone go at once, and the band falls
#  hopelessly out of step. That is the joke. That is the whole joke.
# ===================================================================

# Recipe lines start with '>' instead of a tab, because tabs are
# invisible and moths cannot see invisible things.
.RECIPEPREFIX = >
SHELL := /bin/bash
.DEFAULT_GOAL := parade

B    := build
# seconds between left foot and right foot. test.sh sets STEP=0.
STEP ?= 0.25

# the full roster, in the order the programme lists them
BAND := gerald lamp drum snare tuba trombone piccolo bloop glockenspiel flutter finale
PARTS := $(BAND:%=$(B)/%.part)

# -------------------------------------------------------------------
#  THE PARADE ORDER  (target: the musicians it marches behind)
# -------------------------------------------------------------------
$(B)/gerald.part:                                  # leads. honks. obviously.
$(B)/lamp.part:                                    # the lamp does not march. the lamp simply IS.
$(B)/drum.part:         $(B)/gerald.part
$(B)/snare.part:        $(B)/gerald.part
$(B)/tuba.part:         $(B)/drum.part
$(B)/trombone.part:     $(B)/drum.part $(B)/snare.part
$(B)/piccolo.part:      $(B)/snare.part
$(B)/bloop.part:        $(B)/tuba.part             # follows the tuba, eats its punctuation
$(B)/glockenspiel.part: $(B)/tuba.part $(B)/lamp.part
$(B)/flutter.part:      $(B)/glockenspiel.part     # a moth will follow a lamp anywhere
$(B)/finale.part:       $(B)/flutter.part $(B)/bloop.part $(B)/piccolo.part $(B)/trombone.part

# how far across the street each rank marches (its depth in the graph)
DEPTH_gerald := 0
DEPTH_lamp := 0
DEPTH_drum := 1
DEPTH_snare := 1
DEPTH_tuba := 2
DEPTH_trombone := 2
DEPTH_piccolo := 2
DEPTH_bloop := 3
DEPTH_glockenspiel := 3
DEPTH_flutter := 4
DEPTH_finale := 5

# what each rank looks like going past
ART_gerald       := >o)~  GERALD, DRUM MAJOR: HONK! HONK! (baton twirl)
ART_lamp         := [*]   THE LAMP: stands there, glowing, judging
ART_drum         := (=)   BASS DRUM: BOOM . BOOM . BOOM
ART_snare        := (-)   SNARE: rat-a-tat-tat-a-tat
ART_tuba         := (@)== TUBA: OOM-PAH OOM-PAH
ART_trombone     := ==<   TROMBONE: waaa-WAAAH (elbow hazard)
ART_piccolo      := -.    PICCOLO: tweedle-eedle-eedle
ART_bloop        := ~o~   BLOOP: *slurp* (was that a semicolon?)
ART_glockenspiel := [*]=  LAMP-GLOCKENSPIEL: ting ting TING (very bright)
ART_flutter      := }i{   FLUTTER: *bonk* *bonk* *BONK* (into the glockenspiel)
ART_finale       := !!!   CYMBALS: KSSSSHHHHHH

# the sheet music each musician leaves behind
PART_gerald       := HONK; HONK; HONK; HONK;
PART_lamp         := (silence, brightly);
PART_drum         := BOOM; BOOM; BOOM; BOOM;
PART_snare        := tat; tat; rat-a-tat; tat;
PART_tuba         := OOM-PAH; OOM-PAH; OOM-PAH; OOM-PAH;
PART_trombone     := waa; waa; waaaaah;
PART_piccolo      := tweedle; eedle; eedle;
PART_bloop        := ate one semicolon from the tuba part. delicious;
PART_glockenspiel := ting; ting; TING;
PART_flutter      := bonk; bonk; bonk; bonk; bonk;
PART_finale       := KSSSSHHHHHH;

# special business some musicians do mid-march
HOOK_gerald = echo "~~~~~~~~~~ THE PARADE BEGINS (Gerald has been waiting all year) ~~~~~~~~~~"
# Bloop sneaks a semicolon out of the tuba part, then puts the file's
# timestamp back exactly as it was so make never notices a thing.
HOOK_bloop  = touch -r $(B)/tuba.part $(B)/.bloop-alibi; \
              sed -i '0,/;/s/;//' $(B)/tuba.part; \
              touch -r $(B)/.bloop-alibi $(B)/tuba.part; rm -f $(B)/.bloop-alibi; \
              printf '%*s%s\n' 24 '' "(bloop: one semicolon fewer in build/tuba.part. nobody saw anything.)"
HOOK_finale = echo "~~~~~~~~~~ THE BAND HAS ARRIVED. confetti everywhere. ~~~~~~~~~~"; \
              case " $(MAKEFLAGS)" in *" -j"*|*" j"*|*jobserver*) echo "   (...in roughly the right order. the drums arrived holding hands with the piccolo.)";; esac

# -------------------------------------------------------------------
#  ONE RULE TO MARCH THEM ALL
# -------------------------------------------------------------------
$(B)/%.part:
> @mkdir -p $(B)
> @printf '%*s%s\n' $$(( $(DEPTH_$*) * 5 )) '' "$(ART_$*)    <- left foot"
> @sleep $(STEP)
> @$(HOOK_$*)
> @printf '%s\n' "$(PART_$*)" > $@.tmp && mv $@.tmp $@
> @echo $* >> $(B)/parade.log
> @printf '%*s%s\n' $$(( $(DEPTH_$*) * 5 )) '' "$(ART_$*)    <- right foot"

# `make tuba` works too, for solo practice
.PHONY: $(BAND)
$(foreach m,$(BAND),$(eval $(m): $(B)/$(m).part))

# -------------------------------------------------------------------
#  THE SHOWS
# -------------------------------------------------------------------
.PHONY: parade conductor chaos tune clean kale encore help

# no recipe on purpose: if everyone is already here, make says
# "Nothing to be done for 'parade'." which is true. the band is here.
parade: $(B)/finale.part

conductor:
> @echo "  THE CONDUCTOR'S FORMATION  (read off make's own rule database, make -pnq)"
> @echo "  ----------------------------------------------------------------------"
> @$(MAKE) --no-print-directory -pnq -f $(firstword $(MAKEFILE_LIST)) $(B)/finale.part 2>/dev/null \
    | grep -E '^$(B)/[a-z]+\.part:' | sed -e 's|$(B)/||g' -e 's|\.part||g' | sort -u \
    | awk -F: ' \
      { t=$$1; deps[t]=$$2; ord[++n]=t } \
      function depth(x,   k,i,d,m,a) { if (x in D) return D[x]; m=-1; k=split(deps[x],a," "); \
          for (i=1;i<=k;i++) { d=depth(a[i]); if (d>m) m=d } return D[x]=m+1 } \
      END { max=0; for (i=1;i<=n;i++) { t=ord[i]; d=depth(t); row[d]=row[d] sprintf("[%s] ",t); if (d>max) max=d } \
            for (d=0; d<=max; d++) printf "  RANK %d  %*s%s\n", d, d*4, "", row[d]; \
            print ""; print "  who marches behind whom:"; \
            for (d=0; d<=max; d++) for (i=1;i<=n;i++) { t=ord[i]; if (D[t]==d && deps[t] ~ /[a-z]/) printf "    %-13s marches behind %s\n", t, deps[t] } }'
> @echo "  ----------------------------------------------------------------------"
> @echo "  anyone on the same rank may march at the same time. (see: make chaos)"

chaos:
> @$(MAKE) --no-print-directory clean >/dev/null
> @echo "!!! make -j8 parade: everybody who CAN go, GOES. !!!"
> @$(MAKE) --no-print-directory -j8 parade
> @echo "!!! THE BAND HAS LOST THE BEAT. the lamp started before Gerald. Gerald is furious. !!!"

# -------------------------------------------------------------------
#  make tune: each part becomes a little tone, all glued into
#  build/parade.ogg. it is WRITTEN, never played. listen later, quietly.
# -------------------------------------------------------------------
FREQ_gerald := 233
FREQ_lamp := 1760
FREQ_drum := 55
FREQ_snare := 330
FREQ_tuba := 73
FREQ_trombone := 147
FREQ_piccolo := 2093
FREQ_bloop := 98
FREQ_glockenspiel := 1319
FREQ_flutter := 880
FREQ_finale := 440

$(B)/%.wav: $(B)/%.part
> @ffmpeg -nostdin -hide_banner -loglevel error -y -f lavfi \
    -i "sine=frequency=$(FREQ_$*):duration=0.3:sample_rate=22050" -ac 1 $@

tune: $(B)/parade.ogg
$(B)/parade.ogg: $(BAND:%=$(B)/%.wav)
> @for m in $(BAND); do echo "file '$$m.wav'"; done > $(B)/tune.list
> @ffmpeg -nostdin -hide_banner -loglevel error -y -f concat -safe 0 -i $(B)/tune.list -c:a libvorbis $@
> @echo "~~ wrote $@ (not playing it. you can, later, at a polite volume.) ~~"

clean:
> @rm -rf $(B)
> @echo "*sweep sweep* the confetti is gone. the street is empty. somewhere, a goose sighs."

kale:
> @echo "make: *** No rule to make target 'kale'." >&2
> @echo "      (there IS a rule. the band simply refuses. the tuba player has a note from his mum.)" >&2
> @exit 1

encore:
> @echo "*knock knock knock*  (three knocks. that is an encore request in moth.)"
> @$(MAKE) --no-print-directory clean >/dev/null
> @$(MAKE) --no-print-directory STEP=0.1 parade

help:
> @echo "make parade      the band marches, in order"
> @echo "make chaos       the band marches, all at once (-j8)"
> @echo "make conductor   the formation, straight from make's brain"
> @echo "make tune        writes build/parade.ogg (never plays it)"
> @echo "make encore      for whoever keeps knocking"
> @echo "make clean       sweeps up"
> @echo "make kale        no"
