#!/bin/sh
# The Royal Archive's own audit. Builds a tiny fixture repository in a temp dir (a handful of
# scrolls, two moths, one goose), shelves it, and checks ranking, stemming, brackets and annals.
#   sh projects/royal-rolls/test.sh
set -u
here=$(CDPATH= cd -- "$(dirname -- "$0")" && pwd)
tmp=$(mktemp -d "${TMPDIR:-/tmp}/royal-archive-test.XXXXXX")
trap 'rm -rf "$tmp"' EXIT INT TERM
pass=0; fail=0
ok()  { pass=$((pass + 1)); printf 'ok   %s\n' "$1"; }
bad() { fail=$((fail + 1)); printf 'FAIL %s\n' "$1"; [ -n "${2:-}" ] && printf '%s\n' "$2" | sed 's/^/     | /'; }
has()  { case $2 in *"$3"*) ok "$1" ;; *) bad "$1" "$2" ;; esac; }
lacks() { case $2 in *"$3"*) bad "$1" "$2" ;; *) ok "$1" ;; esac; }

# The fixture: a little repository with known scrolls.
repo=$tmp/repo
mkdir -p "$repo"
g() { git -C "$repo" -c user.name=Fixture -c user.email=fixture@example.invalid "$@" >/dev/null 2>&1; }
commit() { # day file subject [body]
  mkdir -p "$repo/$(dirname "$2")"; echo "$3" >> "$repo/$2"; g add -A
  GIT_AUTHOR_DATE="$1T12:00:00" GIT_COMMITTER_DATE="$1T12:00:00" g commit -q -m "$3" ${4:+-m "$4"}
}
g init -q
commit 2026-01-01 README.md "Initial commit"
commit 2026-01-02 projects/pond/pond.sh "pond (Dusty): a pond where the goose may honk at dawn"
commit 2026-01-02 projects/pond/README.md "pond: tidy the reeds" "Somewhere in the reeds a goose was seen, briefly."
commit 2026-01-02 projects/lamp/lamp.lua "lamp (Flutter): a lamp for bonking, and soup"
commit 2026-01-03 projects/lamp/README.md "lamp (Flutter): a trifle beside the lamp" "Co-Authored-By: Nobody <nobody@example.invalid>"
commit 2026-01-03 projects/office/seal.sh "office (Sir Bartholomew): the seals of office, with ceremony"

work=$tmp/work
run() { ARCHIVE_REPO=$repo ARCHIVE_WORK=$work NO_COLOR=1 sh "$here/archive.sh" "$@" 2>&1; }

# Search builds the database itself when it is missing.
out=$(run search goose)
[ -f "$work/archive.db" ] && ok "search builds the database when it is missing" || bad "search builds the database when it is missing" "$out"
has "counts two scrolls for goose" "$out" "finds two scrolls concerning 'goose'"
first=$(printf '%s\n' "$out" | grep -m1 '^  Scroll')
has "a goose in the subject outranks a goose in the body" "$first" "Scroll 2,"
has "the snippet brackets the word" "$out" "[goose]"
has "the author is shown as the moth" "$first" "in the hand of Dusty"
has "the short hash is shown" "$first" "($(git -C "$repo" log --format=%h --skip=4 -1))"
lacks "no colour with NO_COLOR" "$out" "$(printf '\033')"
has "a courtly farewell" "$out" "The Archivist bows"

# Stemming.
out=$(run search honking)
has "porter stemming: honking finds honk" "$out" "finds one scroll concerning 'honking'"
has "the stemmed match is bracketed as written" "$out" "[honk]"
out=$(run search bonked)
has "porter stemming: bonked finds bonking" "$out" "[bonking]"

# Several words, all of them; then any of them.
out=$(run search lamp soup)
has "two words narrow to the scroll with both" "$out" "finds one scroll concerning 'lamp soup'"
out=$(run search lamp zebra)
has "falls back to any word when none has all" "$out" "No single scroll speaks of all of 'lamp zebra'"
has "the fallback still counts" "$out" "two scrolls concerning some part of"
out=$(run search zebra)
has "nothing found, with dignity" "$out" "finds no scroll concerning 'zebra'"

# Visitors may not smuggle FTS syntax or SQL quotes.
out=$(run search 'goose"' "O'Reilly" 'NEAR(' '*')
lacks "quotes and syntax do not break the query" "$out" "Error"
lacks "quotes and syntax do not break the query (2)" "$out" "regrets"
out=$(run search)
has "searching for nothing is refused" "$out" "cannot search for nothing"

# Co-Authored-By lines are not shelved as body text.
out=$(run search nobody)
has "co-author trailers are left out" "$out" "finds no scroll"

# The annals.
out=$(run annals)
has "annals: the reign of the Porch Light" "$out" "In the reign of the Porch Light, six scrolls were written across three days, from 2026-01-01 to 2026-01-03."
has "annals: the busiest day" "$out" "The busiest day was 2026-01-02, when three scrolls were set down"
has "annals: the eldest scroll" "$out" "The eldest scroll, of 2026-01-01, reads: \"Initial commit\""
has "annals: Flutter's commits" "$out" "$(printf '  %-34s %4d scrolls' Flutter 2)"
has "annals: Sir Bartholomew's commits" "$out" "$(printf '  %-34s %4d scroll ' 'Sir Bartholomew Wigglesworth III' 1)"
has "annals: unattributed scrolls go to the Household" "$out" "$(printf '  %-34s %4d scrolls' 'the Household' 2)"
has "annals: the goose is the most spoken of" "$out" "The resident most spoken of is Baron Gerald the goose, named in two scrolls."
has "annals: then the lamp" "$out" "$(printf "  %-34s %4d" "the lamp" 2)"
has "annals: busiest gallery" "$out" "$(printf '  %-34s %4d times' lamp 2)"

# The views answer directly too.
db=$work/archive.db
v=$(sqlite3 -batch "$db" "SELECT moth || '=' || scrolls FROM moth_commits WHERE moth='Dusty'" </dev/null)
[ "$v" = "Dusty=1" ] && ok "view moth_commits" || bad "view moth_commits" "$v"
v=$(sqlite3 -batch "$db" "SELECT day || '=' || scrolls FROM busiest_days LIMIT 1" </dev/null)
[ "$v" = "2026-01-02=3" ] && ok "view busiest_days" || bad "view busiest_days" "$v"
v=$(sqlite3 -batch "$db" "SELECT count(*) FROM seals WHERE gallery='pond'" </dev/null)
[ "$v" = "2" ] && ok "table seals knows the galleries" || bad "table seals knows the galleries" "$v"

# Freshness: a new scroll is noticed without an explicit build.
commit 2026-01-04 projects/pond/pond.sh "pond (Dusty): the goose returns, honking"
out=$(run search goose)
has "a new commit is shelved on the next search" "$out" "finds three scrolls"

# Reads no stdin: a pipe full of SQL changes nothing, and nothing hangs.
out=$(printf 'DROP TABLE scrolls;\n' | run search goose)
has "stdin is ignored" "$out" "finds three scrolls"

# Writes only inside its work directory.
before=$(git -C "$repo" status --porcelain)
run build >/dev/null
after=$(git -C "$repo" status --porcelain)
[ "$before" = "$after" ] && ok "the fixture repo is left untouched" || bad "the fixture repo is left untouched" "$after"
left=$(ls "$work")
[ "$left" = "archive.db" ] && ok "work/ holds only the database afterwards" || bad "work/ holds only the database afterwards" "$left"

# Usage.
run nonsense >/dev/null; [ $? -eq 2 ] && ok "an unknown command exits 2" || bad "an unknown command exits 2"

# The real museum, quickly (skipped if this is not a git checkout).
if git -C "$here" rev-parse HEAD >/dev/null 2>&1; then
  rw=$tmp/real
  start=$(date +%s)
  out=$(ARCHIVE_WORK=$rw NO_COLOR=1 sh "$here/archive.sh" search goose 2>&1)
  out2=$(ARCHIVE_WORK=$rw NO_COLOR=1 sh "$here/archive.sh" annals 2>&1)
  secs=$(( $(date +%s) - start ))
  has "the real museum has geese" "$out" "concerning 'goose'"
  has "the real museum has annals" "$out2" "In the reign of the Porch Light"
  [ "$secs" -lt 10 ] && ok "build, search and annals of the real museum in under ten seconds (${secs}s)" || bad "under ten seconds" "${secs}s"
fi

printf '\n%d passed, %d failed\n' "$pass" "$fail"
[ "$fail" -eq 0 ]
