#!/bin/sh
# Gallery CLI: The Illuminated Marginalia. The Royal Scribe writes courtly glosses in the margins of
# the museum's history, as git notes on their own ref, refs/notes/marginalia (never the default ref).
#
#   sh projects/marginalia/scribe.sh preview [N]     what the Scribe WOULD write; writes nothing at all
#   sh projects/marginalia/scribe.sh illuminate [N]  writes the notes (skips commits already glossed)
#   sh projects/marginalia/scribe.sh read [N]        the history, with its margins
#   sh projects/marginalia/scribe.sh erase [--yes]   scrapes the margins clean (deletes the ref)
#
# N defaults to 12. MARGINALIA_REPO picks the repository (default: the museum this script lives in).
# The notes are purely local: nothing here pushes, fetches or configures the ref to travel anywhere.
# POSIX sh + git + awk. No stdin is read except by erase's confirmation. NO_COLOR is honoured.
# Composed by Sir Bartholomew Wigglesworth III, Keeper of the Rolls, here acting as Royal Scribe.
set -u
REF=refs/notes/marginalia
here=$(CDPATH= cd -- "$(dirname -- "$0")" && pwd)
repo=${MARGINALIA_REPO:-$here/../..}
# Reading must never take a lock or refresh anything inside .git.
GIT_OPTIONAL_LOCKS=0; export GIT_OPTIONAL_LOCKS
GIT_PAGER=cat; export GIT_PAGER

g() { git -C "$repo" "$@"; }

if [ -t 1 ] && [ -z "${NO_COLOR:-}" ] && [ "${TERM:-}" != dumb ]; then
  RED=$(printf '\033[31m'); BOLD=$(printf '\033[1m'); DIM=$(printf '\033[2m'); OFF=$(printf '\033[0m')
else
  RED=; BOLD=; DIM=; OFF=
fi

die() { printf 'The Scribe sets down his quill: %s\n' "$1" >&2; exit 2; }

count_arg() {
  case ${1:-12} in
    ''|*[!0-9]*|0) die "'${1:-}' is not a number of commits a Scribe can count (try 12)." ;;
    *) printf '%s\n' "${1:-12}" ;;
  esac
}

g rev-parse --git-dir >/dev/null 2>&1 </dev/null || die "there is no git repository at $repo."
g rev-parse --verify -q HEAD >/dev/null 2>&1 </dev/null || die "this repository has no commits yet; the margins await a page."

# The glossary. Reads "hash<TAB>subject" lines and prints "hash<TAB>subject<TAB>gloss".
# Everything is chosen from the hash, so the same commit always earns the same gloss.
GLOSS_AWK='
function hx(s, from, len,   i, n) { n = 0; for (i = from; i < from + len; i++) n = n * 16 + index("0123456789abcdef", substr(s, i, 1)) - 1; return n }
function pick(list, seed,   a, k) { k = split(list, a, "|"); return a[seed % k + 1] }
BEGIN { FS = "\t" }
{
  h = tolower($1); subj = $2; low = tolower(subj)
  s1 = hx(h, 1, 4); s2 = hx(h, 5, 4); s3 = hx(h, 9, 4); s4 = hx(h, 13, 4)

  opener = pick("Here|Lo, here|Mark well: here|In this place|Behold, here|Let it be recorded that here|Upon this leaf", s1)

  # The matter of the leaf: the first thing the Scribe recognises, in order of precedence.
  if (low ~ /goose|geese|gerald|honk/)
    body = pick("the Goose did honk, and the ink did run for fear|Baron Gerald passed through the margin, leaving a footprint and no apology|a honk was heard in the scriptorium, and three monks resigned|the Goose was consulted, and replied only in honks, which the Scribe has faithfully transcribed as HONK", s2)
  else if (low ~ /bloop/)
    body = pick("Bloop did bloop, which is all that Bloop has ever done, and all that was asked|the Scribe drew Bloop in the margin, and Bloop drew the Scribe back, rather better|Bloop was present, and the page is damp|a small round Bloop sat upon the vellum and would not be moved", s2)
  else if (low ~ /soup/)
    body = pick("soup was spoken of, though the Mayor has forbidden it|a bowl of soup was set upon the manuscript, and this stain is its witness|the Scribe smelt soup and lost his place|soup entered the record, as soup so often does, uninvited", s2)
  else if (low ~ /semicolon|gremlin/)
    body = pick("the gremlin did feast upon a semicolon, and was not sorry|a semicolon was lost, and the gremlin wears a guilty smile|the gremlin licked his lips, and a full stop is missing also|the Scribe has drawn a small fence about this semicolon, to keep the gremlin off", s2)
  else if (low ~ /mittens|mayor/)
    body = pick("Mayor Mittens did sit upon this page, which is now hers|a paw-print marks the approval of Mayor Mittens|Mayor Mittens issued an edict, and the edict was a nap", s2)
  else if (low ~ /trifle/)
    body = pick("a trifle was sworn upon, and the oath held|the Scribe was offered trifle, and accepted, and this is custard|trifle, layered and solemn, entered the record", s2)
  else if (low ~ /(^|[^a-z])fix(es|ed|ing)?([^a-z]|$)|repair|(^|[^a-z])mend/)
    body = pick("a thing that was broken was mended, and the Scribe pretends it was never broken|a fault was put right, quietly, before the Queen noticed|the moths mended a tear in the vellum, with thread and resolve|a crooked line was set straight, and nobody shall speak of it", s2)
  else if (low ~ /lamp|porch|candle/)
    body = pick("a lamp was lit, and every moth in the realm turned to look|the light was tended, as is the first duty of moths|a candle burned, and the Scribe drew near, unwisely", s2)
  else if (low ~ /basement|cellar|below stairs/)
    body = pick("a door below stairs was opened, and a draught came up|the Scribe went down to the basement with a candle, and came back with a room|the Court Below Stairs gained a new door, and a new echo", s2)
  else if (low ~ /test|check|audit/)
    body = pick("the work was put to the test, and the test said ok|the Inspector came with a ledger, and ticked every box|a trial was held, and the defendant (the code) was acquitted|the moths asked the code many questions, and it answered all of them", s2)
  else if (low ~ /merge/)
    body = pick("two roads became one, and the Scribe drew a little bridge|branches were joined, as in a royal marriage, with fewer speeches", s2)
  else
    body = pick("a deed was done, and the Scribe, not wholly understanding it, approves|the work went on, as work does, and the Scribe drew a small snail to mark it|something was made, and it was good, or at least it compiled|a moth laboured in silence, and the Scribe respects silence|the history grew one leaf longer, and the Scribe trimmed his quill", s2)

  ending = pick(".|; so it is written.|, and the Scribe saw that it was good.|. Long may it run.|, and none may say otherwise.|; witness this flourish.", s3)
  gloss = opener " " body ending

  # Whose hand: a moth named in the leaf earns a second line.
  hand = ""
  if (low ~ /sir bartholomew|wigglesworth/)
    hand = pick("The hand is that of Sir Bartholomew Wigglesworth III, the full name, if you please.|The seal is Sir Bartholomew Wigglesworth III'"'"'s, and the Scribe (being the same moth) finds it excellent.|Sir Bartholomew Wigglesworth III wrote this with ceremony, and the ceremony was long.", s4)
  else if (low ~ /dusty/)
    hand = pick("The hand is Dusty'"'"'s, and there is a fine powder on the page.|Dusty passed this way, and the Scribe sneezed thrice.|The good moth Dusty wrought this, humming.", s4)
  else if (low ~ /flutter/)
    hand = pick("The hand is Flutter'"'"'s, too quick to be drawn.|Flutter came by at speed, and the candle wobbled.|Flutter wrought this, and the margin is still trembling.", s4)
  else if (low ~ /wick/)
    hand = pick("Wick, our lamp, did shine upon this work.|By the light of Wick was this leaf written.|The Porch Light approved, and the moths gathered round.", s4)
  if (hand != "") gloss = gloss " " hand
  # Trials counted in the leaf are honoured by number.
  if (match(low, /[0-9]+ ([a-z]+ )?(checks|tests)/)) {
    num = substr(low, RSTART, RLENGTH); sub(/ .*/, "", num)
    gloss = gloss " " num pick(" trials were held, and the code survived them all.| witnesses were called, and none spoke against it.| questions were put, and every one was answered.", s4)
  }
  printf "%s\t%s\t%s\n", $1, subj, gloss
}'

# glosses N: the last N commits on HEAD, each with its gloss.
glosses() { g log -n "$1" --format='%H%x09%s' HEAD </dev/null | awk "$GLOSS_AWK"; }

has_note() { g notes --ref=marginalia show "$1" >/dev/null 2>&1 </dev/null; }

# A short roman numeral for each folio, as is proper.
ROMAN_AWK='function short(s) { return length(s) > 64 ? substr(s, 1, 61) "..." : s }
function roman(n,   r, v, s, i) { split("1000 900 500 400 100 90 50 40 10 9 5 4 1", v, " "); split("m cm d cd c xc l xl x ix v iv i", s, " ");
  r = ""; for (i = 1; i <= 13; i++) while (n >= v[i]) { r = r s[i]; n -= v[i] } return r }'

# Prints one folio: a subject, then the gloss in the margin with a drop capital, wrapped.
FOLIO_AWK=$ROMAN_AWK'
BEGIN { FS = "\t"; W = 66 }
{
  n++; h = substr($1, 1, 7); subj = $2; gloss = $3; flag = $4
  printf "%sFolio %s.%s %s%s%s  %s(%s)%s\n", DIM, roman(n), OFF, BOLD, short(subj), OFF, DIM, h, OFF
  cap = substr(gloss, 1, 1); rest = substr(gloss, 2)
  k = split(rest, w, " "); line = RED "[" cap "]" OFF w[1]; len = 3 + length(w[1])
  for (i = 2; i <= k; i++) {
    if (len + 1 + length(w[i]) > W) { printf "      |  %s\n", line; line = "   " w[i]; len = 3 + length(w[i]) }
    else { line = line " " w[i]; len += 1 + length(w[i]) }
  }
  printf "      |  %s\n", line
  if (flag != "") printf "      |  %s(%s)%s\n", DIM, flag, OFF
  print ""
}'

preview() {
  n=$(count_arg "${1:-}")
  printf '%sTHE ILLUMINATED MARGINALIA%s\n' "$BOLD" "$OFF"
  printf 'A preview of what the Royal Scribe would write in the margins of the last %s leaves.\n' "$n"
  printf 'Nothing is written; the quill is dry. (Notes would go on %s.)\n\n' "$REF"
  glosses "$n" | while IFS=$(printf '\t') read -r h subj gloss; do
    if has_note "$h"; then flag="this leaf is already illuminated"; else flag=; fi
    printf '%s\t%s\t%s\t%s\n' "$h" "$subj" "$gloss" "$flag"
  done | awk -v RED="$RED" -v BOLD="$BOLD" -v DIM="$DIM" -v OFF="$OFF" "$FOLIO_AWK"
  printf 'Here endeth the preview. To ink it for real: scribe.sh illuminate %s\n' "$n"
}

illuminate() {
  n=$(count_arg "${1:-}")
  added=0; kept=0
  tab=$(printf '\t')
  list=$(glosses "$n") || die "the history could not be read."
  while IFS=$tab read -r h subj gloss; do
    [ -n "$h" ] || continue
    if has_note "$h"; then kept=$((kept + 1)); continue; fi
    if g notes --ref=marginalia add -m "$gloss" "$h" </dev/null >/dev/null 2>&1; then
      added=$((added + 1)); printf '  inked  %s  %s\n' "$(printf '%s' "$h" | cut -c1-7)" "$subj"
    else
      die "the ink would not take on $h (has git a name and email for the Scribe?)."
    fi
  done <<LEAVES
$list
LEAVES
  printf 'The Scribe inked %s new glosses and left %s that were already written, on %s.\n' "$added" "$kept" "$REF"
  printf 'They stay in this repository: the Scribe does not send his margins abroad.\n'
}

read_margins() {
  n=$(count_arg "${1:-}")
  printf '%sTHE ILLUMINATED MARGINALIA, as written%s\n\n' "$BOLD" "$OFF"
  if ! g rev-parse --verify -q "$REF" >/dev/null 2>&1 </dev/null; then
    printf 'The margins are bare: nothing has been illuminated yet. (Try scribe.sh preview.)\n'; return 0
  fi
  # %x1e separates the leaves, since a note may (in principle) run to several lines.
  g log -n "$n" --no-notes --notes=marginalia --format='%H%x09%s%x09%N%x1e' HEAD </dev/null |
  awk -v RED="$RED" -v BOLD="$BOLD" -v DIM="$DIM" -v OFF="$OFF" "$ROMAN_AWK"'
    BEGIN { RS = "\036"; FS = "\t" }
    { sub(/^\n+/, ""); if ($0 == "") next
      n++; note = $3; gsub(/\n+$/, "", note); gsub(/\n/, " ", note)
      printf "%sFolio %s.%s %s%s%s  %s(%s)%s\n", DIM, roman(n), OFF, BOLD, short($2), OFF, DIM, substr($1, 1, 7), OFF
      if (note == "") printf "      |  %s(a bare margin)%s\n\n", DIM, OFF
      else { printf "      |  %s[%s]%s", RED, substr(note, 1, 1), OFF
        k = split(substr(note, 2), w, " "); len = 3
        for (i = 1; i <= k; i++) { if (i > 1 && len + 1 + length(w[i]) > 66) { printf "\n      |    "; len = 3 } else if (i > 1) { printf " "; len++ } printf "%s", w[i]; len += length(w[i]) }
        printf "\n\n" } }'
}

erase() {
  if ! g rev-parse --verify -q "$REF" >/dev/null 2>&1 </dev/null; then
    printf 'The margins are already bare; there is nothing to erase.\n'; return 0
  fi
  if [ "${1:-}" != --yes ]; then
    printf 'Erase every gloss on %s? This scrapes the vellum clean. Type yes to proceed: ' "$REF"
    read -r answer || answer=
    case $answer in yes|YES|Yes|y|Y) ;; *) printf 'The Scribe lowers his knife. Nothing was erased.\n'; return 1 ;; esac
  fi
  g update-ref -d "$REF" </dev/null || die "the ref would not be erased."
  printf 'The margins of %s are scraped clean. The Scribe sighs, and sharpens his quill.\n' "$REF"
}

case ${1:-} in
  preview)    shift; preview "${1:-}" ;;
  illuminate) shift; illuminate "${1:-}" ;;
  read)       shift; read_margins "${1:-}" ;;
  erase)      shift; erase "${1:-}" ;;
  *) sed -n '2,13p' "$0" | sed 's/^# \{0,1\}//'; [ -z "${1:-}" ] || exit 2 ;;
esac
