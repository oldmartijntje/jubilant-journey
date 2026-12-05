#!/usr/bin/env bash
# test.sh -- checks for the Esoteric Annexe. Run from anywhere.
cd "$(dirname "$0")" || exit 1
pass=0 fail=0
check() {  # check NAME EXPECTED ACTUAL
    if [[ $2 == "$3" ]]; then (( pass++ )); printf '  ok    %s\n' "$1"
    else (( fail++ )); printf '  FAIL  %s\n        want: %q\n        got:  %q\n' "$1" "$2" "$3"; fi
}
nl=$'\n'

echo "== the classics"
hello='++++++++[>++++[>++>+++>+++>+<<<<-]>+>+>->>+[<]<-]>>.>---.+++++++..+++.>>.<-.<.+++.------.--------.>>+.>++.'
check "Hello World! (from the literature)" "Hello World!" "$(./bf.sh -e "$hello")"
check "cat program echoes stdin"           "abc"          "$(printf abc | ./bf.sh -e ',[.,]')"
check "nested loops: 8 times 8 plus 1"     "A"            "$(./bf.sh -e '++++++++[>++++++++<-]>+.')"

echo "== wrapping cells"
plus66=$(printf '+%.0s' {1..66})
plus256=$(printf '+%.0s' {1..256})
plus65=$(printf '+%.0s' {1..65})
check "0 - 1 = 255, then +66 wraps to 65"  "A" "$(./bf.sh -e "-$plus66.")"
check "256 pluses wrap to 0 (loop skipped)" "A" "$(./bf.sh -e "$plus256[-]$plus65.")"
check "minus one is byte 255"              "377" "$(./bf.sh -e '-.' | od -An -to1 | tr -d ' \n')"
check "EOF sets the cell to 0"             "A" "$(printf '' | ./bf.sh -e "$plus65>+,[<->-]<.")"

echo "== bracket errors"
err=$(./bf.sh -e '+[[-]' 2>&1); rc=$?
check "unmatched [ exits 2"                "2" "$rc"
check "unmatched [ explains itself"        "yes" "$([[ $err == *"unmatched '['"* ]] && echo yes)"
err=$(./bf.sh -e '+]' 2>&1); rc=$?
check "unmatched ] exits 2"                "2" "$rc"
check "unmatched ] explains itself"        "yes" "$([[ $err == *"unmatched ']'"* ]] && echo yes)"
./bf.sh -e '<' 2>/dev/null; check "falling off the tape exits 3" "3" "$?"

echo "== motto.bf"
check "motto and portrait" "BLOOP WAS HERE$nl (o o)$nl (~~~) burp" "$(./bf.sh motto.bf)"

echo "== honk.bf"
check "0 honks is silence" ""                     "$(printf 0 | ./bf.sh honk.bf)"
check "1 honk"             "HONK"                 "$(printf 1 | ./bf.sh honk.bf)"
check "3 honks"            "HONK${nl}HONK${nl}HONK" "$(printf 3 | ./bf.sh honk.bf)"
check "9 honks"            "9" "$(printf 9 | ./bf.sh honk.bf | grep -c '^HONK$')"

echo "== semicolon-eater.bf"
eat() { printf '%s' "$1" | ./bf.sh semicolon-eater.bf; }
check "no semicolons, untouched"  "hello bloop"      "$(eat 'hello bloop')"
check "one semicolon eaten"       "int x = 5"        "$(eat 'int x = 5;')"
check "a whole buffet"            "abc"              "$(eat ';;a;b;;;c;')"
check "only semicolons: empty"    ""                 "$(eat ';;;;;;')"
check "multi-line C"              "for(i=0i<3i++)${nl}x++" "$(eat "for(i=0;i<3;i++);${nl}x++;")"
check "colon survives (58)"       "a:b<c"            "$(eat 'a:b<;c')"
check "empty input"               ""                 "$(eat '')"

echo
echo "$pass passed, $fail failed"
(( fail == 0 ))
