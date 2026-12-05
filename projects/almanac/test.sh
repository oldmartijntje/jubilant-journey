#!/bin/sh
# sh projects/almanac/test.sh: checks the almanac against a tiny fake history
here=$(dirname "$0"); fail=0
out=$(awk -v plain=1 -f "$here/almanac.awk" "$here/fixtures/tiny.log")
check() { if printf '%s\n' "$out" | grep -qF -- "$2"; then echo "  ✓ $1"; else echo "  ✗ $1 (wanted: $2)"; fail=1; fi; }
check "counts commits and days"   "5 commits, 2026-12-03 to 2026-12-04, over 2 days"
check "finds the busiest hour"    "The moon stands over 02:00 (2 commits)"
check "night share"               "80% of the museum was built after 22:00 or before 06:00"
check "busiest day"               "The busiest day was 2026-12-04, with 3 commits."
check "wings ranked"              "gremlin            ■■■■■■■■■■■■■■■■■■■■■■■■ 2"
check "counts Bloop"              "Bloop        2"
check "kale is singular"          "Kale is mentioned 1 time,"
check "shortest record"           "The shortest is 14: \"Initial commit\""
empty=$(printf '' | awk -v plain=1 -f "$here/almanac.awk"); [ $? -eq 1 ] && echo "  ✓ empty history exits 1" || { echo "  ✗ empty history"; fail=1; }
[ $fail -eq 0 ] && printf "\n  The almanac is in order.\n" || printf "\n  The almanac has a misprint.\n"
exit $fail
