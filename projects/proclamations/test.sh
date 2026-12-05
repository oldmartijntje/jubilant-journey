#!/usr/bin/env bash
# test.sh -- the Royal Inspection of the Proclamation Engine.
#   bash projects/proclamations/test.sh
set -uo pipefail
cd "$(dirname "$0")"
pass=0; fail=0
check() {  # check NAME EXPECTED ACTUAL
    if [ "$2" == "$3" ]; then pass=$((pass+1)); echo "ok   $1"
    else fail=$((fail+1)); echo "FAIL $1"; diff <(echo "$2") <(echo "$3") | sed 's/^/     /'; fi
}
decree()   { printf '%s\n' "$1" | sed -Ef decree.sed; }
numerals() { printf '%s\n' "$1" | sed -Ef numerals.sed; }

# A Roman numeral reference, written in plain bash by a less dignified hand.
roman() {
    local n=$1 r="" i v=(1000 900 500 400 100 90 50 40 10 9 5 4 1) s=(M CM D CD C XC L XL X IX V IV I)
    for i in "${!v[@]}"; do while ((n >= v[i])); do r+=${s[i]}; ((n -= v[i])); done; done
    echo "$r"
}
ref=$(for n in $(seq 1 3999); do roman "$n"; done)

# 1. numerals.sed agrees with the reference for every number the Romans could write
check "numerals: all of 1..3999" "$ref" "$(seq 1 3999 | sed -Ef numerals.sed)"

check "numerals: seven to a line, all of 1..3999" "$(paste -d' ' - - - - - - - <<<"$ref")" \
    "$(seq 1 3999 | paste -d' ' - - - - - - - | sed -Ef numerals.sed)"

# 2. the Royal Abacus counts 1..500 Articles in Roman numerals, never touching a digit
check "abacus: 500 Articles" "$(head -500 <<<"$ref")" \
    "$(yes 'moth' | head -500 | sed -Ef ceremony.sed | sed -n 's/^Article \([IVXLCDM]*\)\. moth$/\1/p')"
check "abacus: blank lines are not Articles" "Article I. a
Article II. b" "$(printf 'a\n\n   \nb\n' | sed -Ef ceremony.sed | grep '^Article')"

# 3. numbers that must not be Romanised
check "numerals: decimals, times, separators, 0, too big" \
    "3.5 10:30 1,000 1/2 0 007 4000 12345 v2" "$(numerals '3.5 10:30 1,000 1/2 0 007 4000 12345 v2')"
check "numerals: several on one line, ordinals" "XLIX and MMXXVI and the III of May" \
    "$(numerals '49 and 2026 and the 3rd of May')"

# 4. the Royal We
check "royal we" "We are tired, so We shall have Our Tea. Give Us Ours." \
    "$(decree "I'm tired, so I'll have my tea. Give me mine.")"
check "royal we: I am / I was" "We are here. We were there." "$(decree 'I am here. I was there.')"

# 5. thee and thou
check "thou art" "Thou art late and thou hast no Hat. Art thou well?" \
    "$(decree "You're late and you have no hat. Are you well?")"
check "thee and thy" "We see thee and thy Cat and thine own Lamp." \
    "$(decree 'I see you and your cat and your own lamp.')"
check "thou after if" "If thou desire it, thou canst." "$(decree 'If you want it, you can.')"

# 6. archaic improvements and commands
check "henceforth, shall, hath" "Henceforth the Goose shall not honk. He hath spoken." \
    "$(decree "From now on the goose won't honk. He has spoken.")"
check "please at the start" "Thou art hereby commanded to close the Door." "$(decree 'please close the door.')"
check "please at the end" "Close the Door, by Royal Command." "$(decree 'Close the door, please.')"
check "dates" "The III day of December, in the Year of Our Lamp MMXXVI" \
    "$(printf 'December 3rd, 2026\n' | sed -Ef decree.sed | sed -Ef numerals.sed)"
check "the human said BOO" "We were NOT startled. (the Court titters)" "$(decree 'BOO! hihi')"

# 7. the full Assembly Line reproduces every sample
for f in examples/*.txt; do
    check "sample: $f" "$(cat "${f%.txt}.proclaimed")" "$(./proclaim.sh "$f")"
done
check "wrapper reads stdin" "Article I. We desire Tea." "$(echo 'I want tea.' | ./proclaim.sh | grep ^Article)"
check "single stage" "We desire Tea." "$(echo 'I want tea.' | ./proclaim.sh --stage decree)"

echo "$pass passed, $fail failed"
[ "$fail" -eq 0 ] && echo "So let it be written." || { echo "Treason in the sed scripts!" >&2; exit 1; }
