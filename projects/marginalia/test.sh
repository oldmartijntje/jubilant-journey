#!/bin/sh
# The Royal Scribe's own audit. Builds a little fixture repository in a temp dir and does all its
# inking there: illuminate and erase are never run against the museum itself.
#   sh projects/marginalia/test.sh
set -u
here=$(CDPATH= cd -- "$(dirname -- "$0")" && pwd)
museum=$(CDPATH= cd -- "$here/../.." && pwd)
tmp=$(mktemp -d "${TMPDIR:-/tmp}/marginalia-test.XXXXXX")
trap 'rm -rf "$tmp"' EXIT INT TERM
pass=0; fail=0
ok()  { pass=$((pass + 1)); printf 'ok   %s\n' "$1"; }
bad() { fail=$((fail + 1)); printf 'FAIL %s\n' "$1"; [ -n "${2:-}" ] && printf '%s\n' "$2" | sed 's/^/     | /'; }
has()   { case $2 in *"$3"*) ok "$1" ;; *) bad "$1" "$2" ;; esac; }
lacks() { case $2 in *"$3"*) bad "$1" "$2" ;; *) ok "$1" ;; esac; }
same()  { [ "$2" = "$3" ] && ok "$1" || bad "$1" "$(printf 'expected:\n%s\ngot:\n%s' "$2" "$3")"; }

# The museum's own refs and notes, to prove at the end that the audit never touched them.
museum_refs() { git -C "$museum" for-each-ref --format='%(refname) %(objectname)' refs/notes; git -C "$museum" config --get-regexp 'notes|remote\..*\.(push|fetch)' 2>/dev/null; }
museum_before=$(museum_refs)

# The fixture.
repo=$tmp/repo
mkdir -p "$repo"
g() { git -C "$repo" -c user.name=Fixture -c user.email=fixture@example.invalid "$@"; }
commit() { echo "$1" >> "$repo/leaf.txt"; g add leaf.txt >/dev/null 2>&1; g commit -q -m "$1" >/dev/null 2>&1; }
g init -q >/dev/null 2>&1
commit "Initial commit"
commit "pond (Dusty): a pond where the goose may honk at dawn"
commit "gremlin: guard the last semicolon; 7 checks"
commit "soup (Flutter): Bloop's soup, forbidden by the Mayor"
commit "office (Sir Bartholomew): fix the seals of office"
commit "a plain afternoon"
# A note on the DEFAULT ref, which the Scribe must leave alone.
g notes add -m "an ordinary note" HEAD >/dev/null 2>&1

# Only ever this repository, with an identity for the Scribe's notes commits.
run() {
  MARGINALIA_REPO=$repo NO_COLOR=1 GIT_AUTHOR_NAME=Scribe GIT_AUTHOR_EMAIL=scribe@example.invalid \
    GIT_COMMITTER_NAME=Scribe GIT_COMMITTER_EMAIL=scribe@example.invalid sh "$here/scribe.sh" "$@" </dev/null 2>&1
}
snapshot() { (cd "$repo/.git" && find . -type f ! -name index | LC_ALL=C sort | while read -r f; do cksum "$f"; done); }
refs() { g for-each-ref --format='%(refname) %(objectname)'; }

# --- preview writes nothing --------------------------------------------------------------------
before=$(refs); files_before=$(snapshot)
start=$(date +%s)
out=$(run preview 12)
elapsed=$(( $(date +%s) - start ))
same "preview leaves every ref as it was" "$before" "$(refs)"
same "preview writes no file inside .git" "$files_before" "$(snapshot)"
[ "$elapsed" -lt 10 ] && ok "preview finishes in under 10 s (${elapsed}s)" || bad "preview is too slow (${elapsed}s)"
has "preview has a title" "$out" "THE ILLUMINATED MARGINALIA"
has "preview shows the subjects" "$out" "pond (Dusty): a pond where the goose may honk at dawn"
has "the gloss has a drop capital" "$out" "|  ["
has "six folios for six commits" "$(printf '%s\n' "$out" | grep -c '^Folio')" "6"
has "folios are numbered in roman" "$out" "Folio vi."
lacks "no colour with NO_COLOR" "$out" "$(printf '\033')"
has "it says the quill is dry" "$out" "Nothing is written"
out3=$(run preview 3)
same "preview N shows N folios" "3" "$(printf '%s\n' "$out3" | grep -c '^Folio')"
has "a bad N is refused" "$(run preview banana)" "is not a number"

# --- the glosses react, and are deterministic ----------------------------------------------------
again=$(run preview 12)
same "the same commits earn the same glosses" "$out" "$again"
gloss_of() { printf '%s\n' "$1" | awk -v s="$2" 'index($0, s) { f = 1; next } f && /^ +\|/ { g = g $0 } f && !/^ +\|/ { exit } END { print g }'; }
goose=$(gloss_of "$out" "pond (Dusty)")
case $goose in *[Gg]oose*|*Gerald*|*honk*) ok "a goose in the message brings a goose to the margin" ;; *) bad "a goose in the message brings a goose to the margin" "$goose" ;; esac
case $goose in *Dusty*) ok "Dusty's hand is recognised" ;; *) bad "Dusty's hand is recognised" "$goose" ;; esac
grem=$(gloss_of "$out" "gremlin: guard")
case $grem in *gremlin*|*semicolon*) ok "the gremlin is noticed" ;; *) bad "the gremlin is noticed" "$grem" ;; esac
has "the number of checks is honoured" "$grem" "7"
case $(gloss_of "$out" "soup (Flutter)") in *Bloop*) ok "Bloop outranks soup" ;; *) bad "Bloop outranks soup" "$(gloss_of "$out" "soup (Flutter)")" ;; esac
sirb=$(gloss_of "$out" "office (Sir Bartholomew)")
has "the full name, if you please" "$sirb" "Wigglesworth"
case $sirb in *mended*|*broken*|*fault*|*crooked*) ok "a fix is noticed" ;; *) bad "a fix is noticed" "$sirb" ;; esac
# A fresh copy of the same history (same hashes) earns identical glosses.
git clone -q "$repo" "$tmp/twin" >/dev/null 2>&1
twin=$(MARGINALIA_REPO=$tmp/twin NO_COLOR=1 sh "$here/scribe.sh" preview 12 </dev/null 2>&1)
same "a clone with the same hashes earns the same glosses" "$(printf '%s\n' "$out" | grep -v 'already')" "$(printf '%s\n' "$twin" | grep -v 'already')"

# --- read, before anything is written -----------------------------------------------------------
has "read says the margins are bare" "$(run read)" "The margins are bare"

# --- illuminate ---------------------------------------------------------------------------------
default_before=$(g notes list)
out=$(run illuminate 4)
has "illuminate inks four glosses" "$out" "inked 4 new glosses"
same "four notes on refs/notes/marginalia" "4" "$(g notes --ref=marginalia list | wc -l | tr -d ' ')"
same "the default notes ref is left alone" "$default_before" "$(g notes list)"
note=$(g notes --ref=marginalia show HEAD 2>/dev/null)
same "the note is the previewed gloss" "$(gloss_of "$(run preview 1)" "a plain afternoon" | sed 's/^ *| *//; s/ *| */ /g; s/\[\(.\)\]/\1/; s/ (this leaf is already illuminated)//' )" "$(printf '%s' "$note" | tr -s ' ')"
same "nothing is configured to push or fetch notes" "" "$(g config --get-regexp 'notes|remote' 2>/dev/null)"
out=$(run preview 6)
same "preview marks illuminated leaves" "4" "$(printf '%s\n' "$out" | grep -c 'already illuminated')"

# --- idempotent ---------------------------------------------------------------------------------
ref_once=$(g rev-parse refs/notes/marginalia)
out=$(run illuminate 4)
has "a second illuminate inks nothing" "$out" "inked 0 new glosses and left 4"
same "and the notes ref does not move" "$ref_once" "$(g rev-parse refs/notes/marginalia)"
out=$(run illuminate 12)
has "a wider illuminate inks only the bare leaves" "$out" "inked 2 new glosses and left 4"

# --- read ---------------------------------------------------------------------------------------
out=$(run read 6)
has "read shows the subjects" "$out" "a plain afternoon"
has "read shows the glosses" "$out" "|  ["
lacks "read does not show the default notes" "$out" "an ordinary note"

# --- erase --------------------------------------------------------------------------------------
out=$(run erase)
has "erase without --yes asks, and declines on silence" "$out" "Nothing was erased"
g rev-parse -q --verify refs/notes/marginalia >/dev/null && ok "and the ref is still there" || bad "and the ref is still there"
out=$(printf 'yes\n' | MARGINALIA_REPO=$repo NO_COLOR=1 sh "$here/scribe.sh" erase 2>&1)
has "erase with a typed yes erases" "$out" "scraped clean"
g rev-parse -q --verify refs/notes/marginalia >/dev/null && bad "the marginalia ref is gone" || ok "the marginalia ref is gone"
run illuminate 2 >/dev/null
out=$(run erase --yes)
has "erase --yes needs no prompt" "$out" "scraped clean"
g rev-parse -q --verify refs/notes/marginalia >/dev/null && bad "erase --yes removes the ref" || ok "erase --yes removes the ref"
same "the default note survives every erasure" "$default_before" "$(g notes list)"
has "erasing bare margins is calm" "$(run erase --yes)" "already bare"

# --- the museum itself ----------------------------------------------------------------------------
same "the museum's notes refs and config are untouched" "$museum_before" "$(museum_refs)"

printf '\n%s passed, %s failed\n' "$pass" "$fail"
[ "$fail" -eq 0 ]
