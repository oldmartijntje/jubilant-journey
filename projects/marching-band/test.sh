#!/usr/bin/env bash
# test.sh: the band inspector checks the parade. exits non-zero on failure.
cd "$(dirname "$0")" || exit 1
pass=0; fail=0
ok()  { echo "  ok    $1"; pass=$((pass+1)); }
bad() { echo "  FAIL  $1"; fail=$((fail+1)); }
M() { make --no-print-directory STEP=0 "$@"; }

BAND="gerald lamp drum snare tuba trombone piccolo bloop glockenspiel flutter finale"
# "musician:who it marches behind"
EDGES="drum:gerald snare:gerald tuba:drum trombone:drum trombone:snare piccolo:snare
bloop:tuba glockenspiel:tuba glockenspiel:lamp flutter:glockenspiel
finale:flutter finale:bloop finale:piccolo finale:trombone"

check_order() {   # $1 = label
  local log=build/parade.log e m lead pm pl
  for e in $EDGES; do
    m=${e%%:*}; lead=${e#*:}
    pm=$(grep -nx "$m" "$log" | head -1 | cut -d: -f1)
    pl=$(grep -nx "$lead" "$log" | head -1 | cut -d: -f1)
    if [[ -z $pm || -z $pl || $pl -ge $pm ]]; then
      bad "$1: $m marched before $lead (log line $pm vs $pl)"; return
    fi
  done
  ok "$1: everyone marched behind whoever they should"
}
all_parts() {     # $1 = label
  local m missing=""
  for m in $BAND; do [[ -s build/$m.part ]] || missing+=" $m"; done
  [[ -z $missing ]] && ok "$1: all $(wc -w <<<"$BAND") parts on the street" || bad "$1: missing parts:$missing"
}

echo "== serial parade =="
M clean >/dev/null
M parade >/dev/null 2>&1 && ok "make parade succeeded" || bad "make parade failed"
all_parts "serial"
check_order "serial"
[[ $(wc -l < build/parade.log) -eq 11 ]] && ok "each musician marched exactly once" || bad "parade.log has $(wc -l < build/parade.log) lines"

echo "== Bloop =="
tuba_semis=$(tr -cd ';' < build/tuba.part | wc -c)
[[ $tuba_semis -eq 3 ]] && ok "tuba part has 3 semicolons (was 4; Bloop ate one)" || bad "tuba part has $tuba_semis semicolons"
grep -q '^OOM-PAH OOM-PAH;' build/tuba.part && ok "it was the first one" || bad "tuba part looks odd: $(cat build/tuba.part)"

echo "== the band is already here =="
out=$(M parade 2>&1)
grep -q "Nothing to be done for 'parade'" <<<"$out" && ok "re-running parade is a no-op" || bad "re-run did work: $out"
make -q STEP=0 parade && ok "make -q agrees everything is up to date (Bloop's alibi holds)" || bad "make -q says something is stale"

echo "== chaos: make -j8 parade =="
M clean >/dev/null
M -j8 parade >/dev/null 2>&1 && ok "make -j8 parade succeeded" || bad "make -j8 parade failed"
all_parts "-j8"
check_order "-j8"
tuba_semis=$(tr -cd ';' < build/tuba.part | wc -c)
[[ $tuba_semis -eq 3 ]] && ok "-j8: Bloop still ate exactly one semicolon" || bad "-j8: tuba has $tuba_semis semicolons"
out=$(M chaos 2>&1)
grep -q "LOST THE BEAT" <<<"$out" && ok "make chaos reports the band has lost the beat" || bad "make chaos was too orderly"

echo "== kale =="
if M kale >/dev/null 2>&1; then bad "make kale succeeded?!"; else ok "make kale refuses (nonzero exit)"; fi

echo "== conductor =="
out=$(M conductor 2>&1)
grep -q "RANK 5 .*\[finale\]" <<<"$out" && grep -q "RANK 0 .*\[gerald\]" <<<"$out" \
  && ok "conductor reads the formation out of make's database" || bad "conductor formation wrong: $out"

echo "== tune (written, never played) =="
if command -v ffmpeg >/dev/null; then
  M tune >/dev/null 2>&1 && [[ -s build/parade.ogg ]] && ok "build/parade.ogg written" || bad "make tune failed"
else
  echo "  skip  no ffmpeg"
fi

echo "== clean =="
M clean >/dev/null; [[ ! -e build ]] && ok "confetti swept" || bad "build/ still there"

echo
echo "$pass passed, $fail failed"
[[ $fail -eq 0 ]]
