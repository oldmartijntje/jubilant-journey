#!/usr/bin/env bash
# Tests for the Night Shift Radio Play. Silent, quick, no terminal needed.
#   bash projects/radio-play/test.sh
set -euo pipefail
cd -- "$(dirname -- "${BASH_SOURCE[0]}")"

PASS=0 FAIL=0
ok() { # description, then a command
  local d=$1; shift
  if "$@"; then PASS=$((PASS + 1)); else FAIL=$((FAIL + 1)); echo "FAIL: $d"; fi
}
has() { grep -qF -- "$2" <<<"$1" || { echo "   missing: $2" >&2; return 1; }; }
lacks() { ! grep -q -- "$2" <<<"$1" || { echo "   unexpected: $2" >&2; return 1; }; }
BEL=$'\a' ESC=$'\e'
no_char() { [[ $1 != *"$2"* ]]; }
flat() { tr -s ' \n' '  ' <<<"$1"; }   # wrapped text, unwrapped

plain=$(./play.sh --fast --no-color)
colour=$(./play.sh --fast --color)

# --- the transcript
ok "--fast --no-color matches the expected transcript" \
  diff -u test/expected-episode-1.txt <(printf '%s\n' "$plain")
ok "no bell in the plain performance"            no_char "$plain" "$BEL"
ok "no bell in the coloured performance"         no_char "$colour" "$BEL"
ok "no ANSI codes with --no-color"               no_char "$plain" "$ESC"
ok "no ANSI codes with NO_COLOR=1"               no_char "$(NO_COLOR=1 ./play.sh --fast)" "$ESC"
ok "no ANSI codes when stdout is not a terminal" no_char "$(./play.sh --fast | cat)" "$ESC"
ok "--color does use colour"                     has "$colour" "$ESC[1;97mGERALD"
ok "colour and plain tell the same story" \
  diff <(sed 's/\x1b\[[0-9;]*m//g; s/\*//g' <<<"$colour") <(sed 's/\*//g' <<<"$plain")

# --- the voices
ok "Gerald speaks in capitals"        has "$plain" "I AM NOT SHOUTING. I HAVE NEVER SHOUTED. THIS IS MY INDOOR HONK."
bloop_lines=$(awk '/^  BLOOP$/ { getline; print }' <<<"$plain")
ok "Bloop has lines"                  has "$bloop_lines" "i am bloop"
ok "Bloop's lines have no semicolons" no_char "$bloop_lines" ";"
ok "Bloop's meals are counted"        has "$(flat "$plain")" "Semicolons eaten by Bloop: 21."
ok "Sir Bartholomew needs breaths"    has "$plain" "(breath)"
ok "Mayor Mittens bans things"        has "$plain" "I ban kazoos [BANNED]."
ok "the moths bonk the studio lamp"   has "$plain" "(lamp bonks tonight: 7)"

# --- every character in the screenplay is known to the station
cast=$(./play.sh --cast | cut -f1)
unknown=0
while IFS= read -r who; do
  grep -qxF -- "$who" <<<"$cast" || { echo "   unknown character in episode-1.script: $who" >&2; unknown=1; }
done < <(grep -oE "^[A-Z][A-Z0-9 .'-]*[A-Z0-9.]:" episode-1.script | sed 's/:$//' | sort -u)
ok "every speaker in episode-1.script is in the cast" test "$unknown" = 0
ok "--check approves episode 1" has "$(./play.sh --check)" "cast all known"

# --- a deliberately broken screenplay gets helpful errors and no show
set +e
broken_out=$(./play.sh --fast --no-color --episode test/broken.script 2>/dev/null)
broken_err=$(./play.sh --fast --no-color --episode test/broken.script 2>&1 >/dev/null)
broken_rc=$?
set -e
ok "broken screenplay exits non-zero"  test "$broken_rc" -ne 0
ok "broken screenplay performs nothing" test -z "$broken_out"
ok "counts the problems"           has "$broken_err" "has 11 problem(s)"
ok "names the unknown directive"   has "$broken_err" "broken.script:3: unknown directive '@director'"
ok "suggests a spelling"           has "$broken_err" "broken.script:5: unknown character 'GERLAD'. Did you mean GERALD?"
ok "asks for capitals"             has "$broken_err" "broken.script:6: speaker names go in CAPITALS, like: GERALD:"
ok "spots an unclosed bracket"     has "$broken_err" "broken.script:7: this cue opens a '[' but never closes it"
ok "spots an unclosed parenthesis" has "$broken_err" "broken.script:8: this stage direction opens a '('"
ok "rejects an unknown cue"        has "$broken_err" "broken.script:9: unknown cue '[SMELL]'"
ok "only moths bonk"               has "$broken_err" "broken.script:10: only moths bonk"
ok "an empty line of dialogue"     has "$broken_err" "broken.script:11: BLOOP opens their mouth"
ok "a pause needs seconds"         has "$broken_err" "broken.script:12: [PAUSE] takes seconds"
ok "a half scene heading"          has "$broken_err" "broken.script:13: a scene heading needs '=='"
ok "an unreadable line"            has "$broken_err" "broken.script:14: cannot tell what this is"
ok "the fine line is not blamed"   lacks "$broken_err" "broken.script:15"

# --- flags
ok "--help explains itself"        has "$(./play.sh --help)" "--episode FILE"
set +e
./play.sh --wobble >/dev/null 2>&1; rc_opt=$?
missing=$(./play.sh --episode no-such.script 2>&1); rc_missing=$?
set -e
ok "an unknown option exits 2"     test "$rc_opt" -eq 2
ok "a missing episode is reported" test "$rc_missing" -ne 0
ok "...by name"                    has "$missing" "no such episode: no-such.script"
est=$(./play.sh --estimate)
between() { (($1 >= $2 && $1 <= $3)); }
ok "episode 1 lasts 3 to 5 minutes at normal speed ($est s)" between "$est" 180 300

# --- the typewriter itself, on a tiny episode, briefly and silently
tiny=$(mktemp); trap 'rm -f "$tiny"' EXIT
printf '%s\n' 'BLOOP: hi;' '[BONK: DUSTY]' > "$tiny"
slow=$(./play.sh --no-color --episode "$tiny")
ok "the typewriter performs a tiny episode" has "$(flat "$slow")" "(lamp bonks tonight: 1)"
ok "the typewriter rings no bell"           no_char "$slow" "$BEL"

# --- lint, if the lint is here (never installed by these tests)
if command -v shellcheck >/dev/null; then
  ok "shellcheck play.sh test.sh" shellcheck play.sh test.sh
else
  echo "(shellcheck not installed; skipped)"
fi

echo "radio-play: $PASS passed, $FAIL failed"
((FAIL == 0))
