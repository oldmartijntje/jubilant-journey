#!/usr/bin/env bash
# test.sh  examine the Charter. Exits non-zero on any failure.
set -uo pipefail
cd "$(dirname "$0")"
export SOURCE_DATE_EPOCH=1796428800 TZ=UTC LC_ALL=C.UTF-8
EXPECTED_PAGES=6     # cover, preamble and Articles I to VII, signing page
ARTICLES=(I II III IV V VI VII)

fail=0; checks=0
ok()  { checks=$((checks+1)); }
bad() { checks=$((checks+1)); fail=$((fail+1)); echo "FAIL: $*"; }
tmp=$(mktemp -d); trap 'rm -rf "$tmp"' EXIT
G=(groff -k -t -e -p -ms -ww)

# 1. No groff warnings or errors, typeset or terminal, with tbl/eqn/pic.
for dev in pdf utf8; do
  w=$("${G[@]}" -T$dev -z charter.ms 2>&1)
  [ -z "$w" ] && ok || bad "groff -T$dev complains:"$'\n'"$w"
done

# 2. It builds, and the build is quiet apart from its one line.
out=$(./build.sh 2>&1) && ok || bad "build.sh failed: $out"
[ "$(printf '%s\n' "$out" | wc -l)" -eq 1 ] && ok || bad "build.sh chatter: $out"

# 3. The PDF is a PDF, of the expected length.
[ "$(head -c4 charter.pdf)" = "%PDF" ] && ok || bad "charter.pdf lacks %PDF header"
n=$(grep -ac '/Type /Page\b' charter.pdf)
[ "$n" -eq "$EXPECTED_PAGES" ] && ok || bad "expected $EXPECTED_PAGES /Type /Page objects, found $n"
if command -v pdfinfo >/dev/null; then
  p=$(pdfinfo charter.pdf | awk '/^Pages:/{print $2}')
  [ "$p" = "$EXPECTED_PAGES" ] && ok || bad "pdfinfo says $p pages"
fi
grep -aq "/CreationDate (D:20261205000000Z" charter.pdf && ok || bad "CreationDate not pinned"

# 4. Every Article in the terminal edition is numbered in sequence, and
#    its section number agrees with its Roman numeral.
mapfile -t heads < <(grep -E '^[0-9]+\.  Article ' charter.txt)
[ ${#heads[@]} -eq ${#ARTICLES[@]} ] && ok || bad "found ${#heads[@]} Articles, expected ${#ARTICLES[@]}"
for i in "${!heads[@]}"; do
  want="$((i+1)).  Article ${ARTICLES[$i]} "
  [[ "${heads[$i]}" == "$want"* ]] && ok || bad "Article out of order: '${heads[$i]}' (wanted '$want...')"
done
# Sections run 1, 2, 3... within each Article.
awk '/^[0-9]+\.  Article /{split($1,a,"."); art=a[1]; s=0; next}
     /^[0-9]+\.[0-9]+\.  /{split($1,a,"."); s++;
       if (a[1]!=art || a[2]!=s) {print "bad section " $1 " under Article " art; bad=1}}
     END{exit bad}' charter.txt && ok || bad "Sections out of sequence"

# 5. The txt edition is plain: no escape codes, no overstrike backspaces.
! grep -q $'[\e\b]' charter.txt && ok || bad "charter.txt has control characters"

# 6. The contents the brief demands are present.
for want in "We, the Residents" "Schedule of Residents" "Bloop" "Baron Gerald" \
            "His Worship" "Mrs Quireworth" "Polite Ghost" "Porch Light" \
            "Doorbell" "Message Board" "Bin" "Night Bus" "Land Registry" \
            "Court Circular" "Soup Ban" "Kale Prohibition" "Right of Gerald" \
            "Pending" "SEAL" "Figure 1"; do
  grep -q "$want" charter.txt && ok || bad "terminal edition lacks '$want'"
done
grep -q '^\.FS' charter.ms && grep -q '^\.TS' charter.ms && grep -q '^\.PS' charter.ms \
  && grep -q '^\.EQ' charter.ms && ok || bad "source lacks footnotes, tbl, pic or eqn"

# 7. Reproducible: a second build in a fresh copy gives identical bytes.
cp charter.ms build.sh "$tmp"/
(cd "$tmp" && ./build.sh >/dev/null) || bad "build in copy failed"
cmp -s charter.pdf "$tmp/charter.pdf" && ok || bad "charter.pdf differs between builds"
cmp -s charter.txt "$tmp/charter.txt" && ok || bad "charter.txt differs between builds"

if [ $fail -eq 0 ]; then echo "charter: all $checks checks passed. So ordered."
else echo "charter: $fail of $checks checks FAILED"; exit 1; fi
