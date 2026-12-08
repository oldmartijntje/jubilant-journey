#!/bin/sh
# Gallery CXLVIII: The Royal Rolls, the Archive's full-text wing.
# Every commit in the museum's history is a scroll; the Archive shelves them in SQLite and
# indexes them with FTS5 (porter stemming, so "honking" finds "honk"), then the Royal Archivist
# reads them back to you in the manner to which scrolls are accustomed.
#
#   sh archive.sh build           shelve the whole git history into work/archive.db
#   sh archive.sh search WORDS    ranked scrolls (bm25), the matching words in [brackets]
#   sh archive.sh annals          the printed annals, from the views
#
# POSIX sh, git, awk and the sqlite3 CLI. Reads no stdin. Writes only inside work/.
# NO_COLOR=1 for a plain page. ARCHIVE_REPO / ARCHIVE_WORK point it elsewhere (the tests do).
# Kept by Sir Bartholomew Wigglesworth III, Keeper of the Rolls. The full name, if you please.

set -eu
exec </dev/null

here=$(CDPATH= cd -- "$(dirname -- "$0")" && pwd)
WORK=${ARCHIVE_WORK:-$here/work}
DB=$WORK/archive.db
if [ -n "${ARCHIVE_REPO:-}" ]; then
  REPO=$ARCHIVE_REPO
else
  REPO=$(git -C "$here" rev-parse --show-toplevel)
fi

US=$(printf '\037')
RS=$(printf '\036')

if [ -z "${NO_COLOR:-}" ] && [ -t 1 ]; then
  GOLD=$(printf '\033[1;33m'); DIM=$(printf '\033[2m'); BOLD=$(printf '\033[1m'); OFF=$(printf '\033[0m')
else
  GOLD=''; DIM=''; BOLD=''; OFF=''
fi

die() { printf 'The Archivist regrets: %s\n' "$*" >&2; exit 1; }

command -v sqlite3 >/dev/null 2>&1 || die "there is no sqlite3 on the shelf."
command -v git >/dev/null 2>&1 || die "there is no git in the building."

q() { sqlite3 -batch -noheader -list -separator "$US" "$DB" "$1"; }

head_of() { git -C "$REPO" rev-parse HEAD 2>/dev/null || die "no scrolls at $REPO (is it a git repository with commits?)"; }

build() {
  mkdir -p "$WORK"
  head=$(head_of)
  tmp=$WORK/archive.db.tmp
  sql=$WORK/load.sql
  rm -f "$tmp" "$sql"
  {
    echo "BEGIN;"
    git -C "$REPO" log --reverse --date=short --name-only \
      --format="${RS}%H${US}%ad${US}%an${US}%s${US}%b${US}" |
    awk -v RS="$RS" -v FS="$US" -v head="$head" '
      function esc(s) { gsub(/\047/, "\047\047", s); return "\047" s "\047" }
      function trim(s) { sub(/^[ \t\n]+/, "", s); sub(/[ \t\n]+$/, "", s); return s }
      function moth_of(s,   pre) {
        pre = s; sub(/:.*/, "", pre)
        if (pre ~ /\(Sir Bartholomew/) return "Sir Bartholomew Wigglesworth III"
        if (pre ~ /\(Dusty/)   return "Dusty"
        if (pre ~ /\(Flutter/) return "Flutter"
        if (pre ~ /\(Wick/)    return "Wick"
        return "the Household"
      }
      NF >= 5 {
        n++
        body = ""; m = split($5, lines, "\n")
        for (i = 1; i <= m; i++) if (lines[i] !~ /^Co-Authored-By:/) body = body lines[i] "\n"
        body = trim(body)
        printf "INSERT INTO scrolls VALUES (%d,%s,%s,%s,%s,%s,%s);\n", n, esc($1), esc($2), esc($3), esc(moth_of($4)), esc($4), esc(body)
        paths = ""; m = split($6, lines, "\n")
        for (i = 1; i <= m; i++) {
          p = trim(lines[i]); if (p == "") continue
          g = "NULL"
          if (p ~ /^projects\/[^\/]+\//) { g = p; sub(/^projects\//, "", g); sub(/\/.*/, "", g); g = esc(g) }
          printf "INSERT INTO seals VALUES (%d,%s,%s);\n", n, esc(p), g
          paths = paths p " "
        }
        printf "INSERT INTO concordance(rowid,subject,body,paths) VALUES (%d,%s,%s,%s);\n", n, esc($4), esc(body), esc(paths)
      }
      END { printf "INSERT INTO meta VALUES (\047head\047,%s),(\047scrolls\047,\047%d\047);\n", esc(head), n }
    '
    echo "INSERT INTO mentions SELECT r.name, c.rowid FROM residents r JOIN concordance c ON concordance MATCH r.query;"
    echo "COMMIT;"
  } > "$sql"
  sqlite3 -batch "$tmp" ".read $here/schema.sql" ".read $sql" >/dev/null || die "the shelving collapsed."
  mv -f "$tmp" "$DB"
  rm -f "$sql"
}

ensure() {
  if [ ! -f "$DB" ] || [ "$(q "SELECT value FROM meta WHERE key='head'" 2>/dev/null)" != "$(head_of)" ]; then
    build
  fi
}

# Number words, as befits a court.
AWKNUM='function word(n) { split("one two three four five six seven eight nine ten eleven twelve", w, " "); return (n >= 1 && n <= 12) ? w[n] : n }
function Word(n,  s) { s = word(n); return toupper(substr(s, 1, 1)) substr(s, 2) }'

search() {
  [ $# -gt 0 ] || die "the Archive cannot search for nothing. Try: archive.sh search goose"
  ensure
  words="$*"
  # Each word becomes a quoted FTS5 term, so no visitor can smuggle in syntax.
  terms=$(printf '%s\n' "$@" | awk '{ gsub(/"/, ""); n = split($0, a, /[ \t]+/); for (i = 1; i <= n; i++) if (a[i] != "") printf "%s\"%s\"", (o++ ? " " : ""), a[i] }')
  [ -n "$terms" ] || die "those words have no letters the Archive can read."
  all=$(printf '%s' "$terms" | sed "s/'/''/g")
  any=$(printf '%s' "$all" | sed 's/" "/" OR "/g')
  match=$all
  total=$(q "SELECT count(*) FROM concordance WHERE concordance MATCH '$match'")
  mode=all
  if [ "$total" -eq 0 ] && [ "$any" != "$all" ]; then
    match=$any; mode=any
    total=$(q "SELECT count(*) FROM concordance WHERE concordance MATCH '$match'")
  fi
  q "SELECT s.id, s.day, s.moth, substr(s.hash,1,7),
            replace(replace(snippet(concordance, -1, '[', ']', '…', 14), char(10), ' '), char(9), ' ')
     FROM concordance JOIN scrolls s ON s.id = concordance.rowid
     WHERE concordance MATCH '$match'
     ORDER BY bm25(concordance, 10.0, 3.0, 0.5), s.id DESC
     LIMIT 10" |
  awk -v FS="$US" -v total="$total" -v words="$words" -v mode="$mode" \
      -v G="$GOLD" -v D="$DIM" -v B="$BOLD" -v O="$OFF" "$AWKNUM"'
    BEGIN {
      if (total == 0) {
        printf "The Archivist searches every shelf, twice, and finds no scroll concerning \047%s\047.\n", words
        print "Perhaps it was never written down. Perhaps Baron Gerald ate it."
        exit
      }
      lead = (mode == "any") ? sprintf("No single scroll speaks of all of \047%s\047, but the Archive finds", words) : "The Archive finds"
      printf "%s %s%s scroll%s%s concerning %s\047%s\047", lead, B, word(total), (total == 1 ? "" : "s"), O, (mode == "any" ? "some part of " : ""), words
      if (total > 10) printf ", and lays the ten most pertinent before you"
      print "."
      print ""
    }
    {
      snip = $5
      if (G != "") { gsub(/\[/, G "[", snip); gsub(/\]/, "]" O, snip) }
      printf "  %sScroll %s%s, %s, in the hand of %s %s(%s)%s\n", B, $1, O, $2, $3, D, $4, O
      printf "      %s\n", snip
    }
    END {
      if (total > 0) { print ""; print "The Archivist bows, and returns the scrolls to their shelves." }
    }'
}

annals() {
  ensure
  {
    q "SELECT 'total', count(*), min(day), max(day), count(DISTINCT day) FROM scrolls"
    q "SELECT 'day', day, scrolls FROM busiest_days LIMIT 3"
    q "SELECT 'moth', moth, scrolls, first_day, last_day FROM moth_commits"
    q "SELECT 'res', name, scrolls FROM most_mentioned WHERE scrolls > 0 LIMIT 6"
    q "SELECT 'gal', gallery, scrolls FROM busiest_galleries LIMIT 5"
    q "SELECT 'eldest', day, subject FROM scrolls ORDER BY id LIMIT 1"
  } | awk -v FS="$US" -v G="$GOLD" -v B="$BOLD" -v O="$OFF" "$AWKNUM"'
    function cut(s, n) { return length(s) > n ? substr(s, 1, n - 1) "…" : s }
    function times(n) { return n == 1 ? "once" : (n == 2 ? "twice" : word(n) " times") }
    $1 == "total"  { total = $2; first = $3; last = $4; days = $5 }
    $1 == "day"    { nd++; dd[nd] = $2; dn[nd] = $3 }
    $1 == "moth"   { nm++; mm[nm] = $2; mn[nm] = $3; mf[nm] = $4; ml[nm] = $5 }
    $1 == "res"    { nr++; rr[nr] = $2; rn[nr] = $3 }
    $1 == "gal"    { ng++; gg[ng] = $2; gn[ng] = $3 }
    $1 == "eldest" { ed = $2; es = $3 }
    END {
      printf "%sTHE ANNALS OF THE SANDBOX MUSEUM%s\n", G, O
      print  "as kept in the Royal Archive by Sir Bartholomew Wigglesworth III, Keeper of the Rolls"
      print  ""
      printf "In the reign of the Porch Light, %s%s scroll%s%s were written across %s day%s, from %s to %s.\n", B, word(total), (total == 1 ? "" : "s"), O, word(days), (days == 1 ? "" : "s"), first, last
      if (nd) printf "The busiest day was %s%s%s, when %s scroll%s set down", B, dd[1], O, word(dn[1]), (dn[1] == 1 ? " was" : "s were")
      if (nd > 1) printf "; then %s (%s)", dd[2], word(dn[2])
      if (nd > 2) printf ", and %s (%s)", dd[3], word(dn[3])
      if (nd) print "."
      printf "The eldest scroll, of %s, reads: \"%s\"\n", ed, cut(es, 70)
      print ""
      print "Of the hands that wrote them:"
      for (i = 1; i <= nm; i++)
        printf "  %-34s %4d scroll%s  (%s to %s)\n", mm[i], mn[i], (mn[i] == 1 ? " " : "s"), mf[i], ml[i]
      print ""
      if (nr) {
        printf "The resident most spoken of is %s%s%s, named in %s scroll%s.\n", B, rr[1], O, word(rn[1]), (rn[1] == 1 ? "" : "s")
        print "After them, in order of precedence:"
        for (i = 2; i <= nr; i++) printf "  %-34s %4d\n", rr[i], rn[i]
        print ""
      }
      if (ng) {
        print "The galleries most often written of:"
        for (i = 1; i <= ng; i++) printf "  %-34s %4d time%s\n", gg[i], gn[i], (gn[i] == 1 ? "" : "s")
        print ""
      }
      print "Here end the annals. God save the Porch Light."
    }'
}

usage() {
  cat <<EOF
The Royal Rolls, Gallery CXLVIII. Usage:
  sh archive.sh build           shelve the museum's git history into work/archive.db
  sh archive.sh search WORDS    find scrolls (all words; any, if none has all)
  sh archive.sh annals          the printed annals
EOF
}

cmd=${1:-}
[ $# -gt 0 ] && shift
case $cmd in
  build)  build; printf 'The Archive has shelved %s scrolls in %s.\n' "$(q "SELECT value FROM meta WHERE key='scrolls'")" "$DB" ;;
  search) search "$@" ;;
  annals) annals ;;
  -h|--help|help) usage ;;
  *) usage >&2; exit 2 ;;
esac
