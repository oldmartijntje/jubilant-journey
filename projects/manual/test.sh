#!/usr/bin/env bash
# test.sh   check the Residents' Manual. Exits non-zero on any failure.
set -uo pipefail
source "$(dirname "$0")/lib.sh"
fail=0; checks=0
ok()  { checks=$((checks+1)); }
bad() { checks=$((checks+1)); fail=$((fail+1)); echo "FAIL: $*"; }

mapfile -t PAGES < <(pages)
[ ${#PAGES[@]} -ge 6 ] && ok || bad "expected at least 6 pages, found ${#PAGES[@]}"

for f in "${PAGES[@]}"; do
  n=$(page_name "$f"); s=$(page_sect "$f"); id="$n($s)"

  # 1. Renders with no groff warnings at all.
  warn=$(groff -man -ww -z "$f" 2>&1)
  [ -z "$warn" ] && ok || bad "$id: groff warnings:"$'\n'"$warn"

  # 2. Lives in the right section folder, and .TH agrees.
  [ "$(basename "$(dirname "$f")")" = "man$s" ] && ok || bad "$id: not in man$s/"
  th=$(awk '/^\.TH/{print $2, $3; exit}' "$f")
  [ "$th" = "$(echo "$n" | tr a-z A-Z) $s" ] && ok || bad "$id: .TH says '$th'"

  # 3. Has a NAME and a SEE ALSO section.
  grep -q '^\.SH NAME' "$f" && ok || bad "$id: no NAME section"
  grep -q '^\.SH SEE ALSO' "$f" && ok || bad "$id: no SEE ALSO section"

  # 4. Every SEE ALSO reference points to a page that exists.
  refs=$(awk '/^\.SH SEE ALSO/{f=1;next} f&&/^\.SH/{exit} f' "$f" |
         grep -oE '^\.[BI]R +[^ ]+ +\([0-9]\)' | sed -E 's/^\.[BI]R +//; s/ +//')
  [ -n "$refs" ] && ok || bad "$id: SEE ALSO lists nothing"
  for r in $refs; do
    rn=${r%(*}; rs=${r#*(}; rs=${rs%)}
    rn=${rn//\\-/-}
    [ -f "$MANUAL_DIR/man$rs/$rn.$rs" ] && ok || bad "$id: SEE ALSO $rn($rs) has no page"
    [ "$rn($rs)" != "$id" ] && ok || bad "$id: SEE ALSO lists itself"
  done
done

# 5. kale(7) says only DO NOT.
desc=$(nroff -man -P-cbou "$MANUAL_DIR/man7/kale.7" | awk '/^DESCRIPTION/{f=1;next} /^[A-Z]/{f=0} f' | tr -s ' \n' ' ' | sed 's/^ //; s/ $//')
[ "$desc" = "DO NOT." ] && ok || bad "kale(7): DESCRIPTION is '$desc', should be 'DO NOT.'"

# 6. The HTML is up to date.
tmp=$(mktemp -d "$MANUAL_DIR/.tmp-html.XXXXXX"); trap 'rm -rf "$tmp"' EXIT
"$MANUAL_DIR/build-html.sh" "$tmp" >/dev/null
if d=$(diff -r "$tmp" "$MANUAL_DIR/html" 2>&1); then ok
else bad "html/ is stale; run ./build-html.sh"$'\n'"$(echo "$d" | head -10)"; fi

echo
if [ $fail -eq 0 ]; then
  echo "All $checks checks passed. The manual is in order. (Bloop has not eaten it yet.)"
else
  echo "$fail of $checks checks failed."
  exit 1
fi
