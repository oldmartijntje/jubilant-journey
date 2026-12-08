#!/usr/bin/env bash
# Tests for the Royal Petitions Office. Quick, silent, no terminal and no whiptail needed.
#   bash projects/petitions-office/test.sh
set -uo pipefail
cd -- "$(dirname -- "${BASH_SOURCE[0]}")"

PASS=0 FAIL=0
ok() { # description, then a command
  local d=$1; shift
  if "$@"; then PASS=$((PASS + 1)); else FAIL=$((FAIL + 1)); echo "FAIL: $d"; fi
}
has()     { grep -qF -- "$2" <<<"$1" || { echo "   missing: $2" >&2; return 1; }; }
flat()    { sed 's/^║ //; s/ *║$//' <<<"$1" | tr -s ' \n' '  '; }   # the parchment, unwrapped
hasf()    { has "$(flat "$1")" "$2"; }
no_char() { [[ $1 != *"$2"* ]]; }
ESC=$'\e'
P=./petition.sh

# --- determinism
a=$($P --decree 42 </dev/null); b=$($P --decree 42 </dev/null)
ok "the same seed gives the same decree"           test "$a" = "$b"
ok "a different seed gives a different decree"     test "$a" != "$($P --decree 43 </dev/null)"
ok "--decree=SEED works too"                       test "$a" = "$($P --decree=42 </dev/null)"
ok "a word is a perfectly good seed"               has "$($P --decree trifle </dev/null)" "(seed: trifle)"

# --- every outcome is reachable, and every petition and seal turns up
all=""; for s in $(seq 1 150); do all+=$($P --decree "$s" </dev/null); all+=$'\n'; done
ok "some petitions are GRANTED"                    has "$all" "PETITION GRANTED"
ok "some petitions are DENIED"                     has "$all" "PETITION DENIED"
ok "some are referred to the Ministry of Goose Affairs" has "$all" "REFERRED TO THE MINISTRY OF GOOSE AFFAIRS"
ok "some petitioners decline to swear on the trifle" has "$all" "declined to swear upon the Royal Trifle"
for p in "Baron Gerald" "ban upon soup" "semicolons for Bloop" "Knight of the Lampshade" "porch lamp" "second helping"; do
  ok "a petition about '$p' turns up" hasf "$all" "$p"
done
for s in "Wax Seal" "trifle custard" "Gerald's footprint" "moth-wing" "potato stamp" "no seal at all"; do
  ok "the seal '$s' turns up" hasf "$all" "$s"
done
ok "an unsworn petition is always denied" \
  test -z "$(awk '/declined to swear/ { u = 1 } /PETITION GRANTED|GOOSE AFFAIRS/ && u { print } /^╚/ { u = 0 }' <<<"$all")"

# --- the frame
widths=$(sed 's/\x1b\[[0-9;]*m//g; s/║/|/g; s/═/=/g; s/╔/+/g; s/╗/+/g; s/╚/+/g; s/╝/+/g' <<<"$all" | grep -v "^$" | while IFS= read -r l; do echo "${#l}"; done | sort -u)
ok "every line of every decree is the same width"  test "$(wc -l <<<"$widths")" = 1
ok "decrees are framed"                            has "$a" "╔══"
ok "decrees are signed in full"                    has "$a" "Sir Bartholomew Wigglesworth III"

# --- colour, speed, stdin
ok "no ANSI codes when stdout is not a terminal"   no_char "$a" "$ESC"
ok "no ANSI codes with NO_COLOR=1"                 no_char "$(NO_COLOR=1 $P --sample </dev/null)" "$ESC"
start=$(date +%s%N); $P --sample </dev/null >/dev/null; ms=$(( ($(date +%s%N) - start) / 1000000 ))
ok "--sample is quick (${ms} ms, under 10 s)"      test "$ms" -lt 10000
ok "--sample prints a decree"                      has "$($P --sample </dev/null)" "ROYAL DECREE No."

# --- the plain ceremony (no whiptail)
plain() { PETITIONS_NO_WHIPTAIL=1 $P "$@"; }
out=$(printf '4\n5 6\nLady Dustwing\n4\ny\n' | plain)
ok "the plain ceremony ends in a decree"           has "$out" "ROYAL DECREE No."
ok "it names the petitioner"                       has "$out" "WHEREAS Lady Dustwing did humbly petition"
ok "it records the petition"                       hasf "$out" "Knight of the Lampshade"
ok "it records the grounds"                        hasf "$out" "I have a note from my mother; The moth looked very sincere;"
ok "it records the seal"                           hasf "$out" "moth-wing impression"
ok "the same answers give the same decree" \
  test "$out" = "$(printf '4\n5 6\nLady Dustwing\n4\ny\n' | plain)"
out=$(printf '6\n\n Gerald \n2\nn\n' | plain)
ok "no grounds is allowed"                         hasf "$out" "grounds: none whatsoever"
ok "refusing the trifle oath means denial"         has "$out" "PETITION DENIED"
out=$(printf '9\nbanana\n1\n\n\n   \nAnn\n7\n1\nmaybe\ny\n' | plain)
ok "nonsense answers are asked again"              has "$out" "WHEREAS Ann did humbly"
out=$(printf '1\n2\n' | plain); rc=$?
ok "running out of answers withdraws politely"     has "$out" "The petitioner withdraws"
ok "...and leaves without fuss (exit 0)"           test "$rc" = 0
ok "q withdraws too"                               has "$(printf 'q\n' | plain)" "The petitioner withdraws"
ok "a name like * is not a glob" \
  has "$(printf '1\n\n*\n1\ny\n' | plain)" "WHEREAS * did humbly"

# --- saving goes into this folder's decrees/, and only there
before=$(ls decrees 2>/dev/null | wc -l)
out=$($P --decree 7 --save </dev/null)
f=$(sed -n 's/^The decree has been filed: //p' <<<"$out")
ok "--save says where it filed the decree"         test -n "$f"
ok "...which is this folder's decrees/"            test "$(dirname -- "$f")" = "$PWD/decrees"
ok "...and the filed copy matches the printed one" test "$(cat -- "$f")" = "$($P --decree 7 </dev/null)"
rm -f -- "$f"; [[ $before == 0 ]] && rmdir decrees 2>/dev/null
ok "decrees/ is gitignored"                        has "$(cat .gitignore)" "decrees/"

# --- arguments
$P --bogus >/dev/null 2>&1; ok "an unknown argument is refused" test $? = 2
$P --decree >/dev/null 2>&1; ok "--decree without a seed is refused" test $? = 2
ok "--help explains itself"                        has "$($P --help)" "--decree SEED"

echo "petitions-office: $PASS passed, $FAIL failed"
(( FAIL == 0 ))
