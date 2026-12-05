#!/usr/bin/env bash
# The choir rehearsal. Exits non-zero if anyone sings a wrong note.
set -uo pipefail
here="$(cd "$(dirname "$0")" && pwd)"; m="timeout 5 m4"
pass=0; fail=0
ok() { if eval "$2"; then pass=$((pass+1)); else fail=$((fail+1)); echo "FAIL: $1"; fi; }
song="$($m "$here/twelve-days.m4")"
ok "twelve verses" '[ "$(grep -c "^On the .* day of curfew" <<<"$song")" -eq 12 ]'
ok "78 gift lines in all (1+2+...+12)" '[ "$(grep -cE "^(a semicolon|and an empty jar|FIVE!|(two|three|four|six|seven|eight|nine|ten|eleven|twelve) )" <<<"$song")" -eq 78 ]'
ok "the jar is full only on day one" '[ "$(grep -c "^a semicolon in a jar" <<<"$song")" -eq 1 ] && [ "$(grep -c "empty jar (Bloop)" <<<"$song")" -eq 11 ]'
ok "kale is rejected eight times (days 5 to 12)" '[ "$(grep -c "RE-JECT-ED! KALE" <<<"$song")" -eq 8 ]'
ok "Bloop gets the last word" '[ "$(tail -n1 <<<"$song")" = "Bloop: \"blorp.\"" ]'
ok "no macro left unexpanded" '! grep -q "TD_" <<<"$song"'
for d in $(seq 1 12); do
  v="$($m -DTD_DAY=$d "$here/twelve-days.m4")"
  ok "day $d has $((d+1)) lines" '[ "$(wc -l <<<"$v")" -eq $((d+1)) ]'
  ok "day $d is the same verse as in the carol" 'grep -qF "$(head -n1 <<<"$v")" <<<"$song"'
done
$m -DTD_DAY=13 "$here/twelve-days.m4" >/dev/null 2>&1; ok "day 13 is refused with exit 2" '[ $? -eq 2 ]'
$m -DTD_DAY=0 "$here/twelve-days.m4" >/dev/null 2>&1; ok "day 0 is refused too" '[ $? -eq 2 ]'
ok "same song every time" '[ "$song" = "$($m "$here/twelve-days.m4")" ]'
echo "$pass passed, $fail failed."; [ $fail -eq 0 ] && echo "The choir may go home. Bloop may not have a semicolon."
exit $((fail > 0))
