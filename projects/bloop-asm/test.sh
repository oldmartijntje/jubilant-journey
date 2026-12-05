#!/usr/bin/env bash
# test.sh -- poke Bloop with a stick and see what comes out.
# usage: ./test.sh [path/to/bloop]   (make test passes work/bloop)
set -u
BLOOP=${1:-work/bloop}
pass=0; fail=0

ok()   { pass=$((pass+1)); echo "  ok    $1"; }
nope() { fail=$((fail+1)); echo "  FAIL  $1"; }
check() { # check NAME EXPECTED ACTUAL
  if [ "$2" == "$3" ]; then ok "$1"; else nope "$1"; printf '        want: %q\n        got:  %q\n' "$2" "$3"; fi
}

[ -x "$BLOOP" ] || { echo "no bloop at $BLOOP (run make)"; exit 1; }
echo "poking $BLOOP ..."

# semicolon removal + count + burp (stdout is a pipe here, so no parade)
out=$(echo "int x = 1; return x;" | "$BLOOP")
check "eats the semicolons" $'int x = 1 return x\nbloop ate 2 semicolons. *BURP*' "$out"

out=$(printf 'one;' | "$BLOOP")
check "singular grammar, newline added" $'one\nbloop ate 1 semicolon. *BURP*' "$out"

out=$(printf 'a;\nb;;\nc\n' | "$BLOOP")
check "multi-line input" $'a\nb\nc\nbloop ate 3 semicolons. *BURP*' "$out"

out=$(echo "no snacks here" | "$BLOOP")
check "zero semicolons hiccup" $'no snacks here\nbloop ate 0 semicolons. *hic* (bloop is still hungry)' "$out"

# --count
check "--count" "4" "$(printf ';;a;;' | "$BLOOP" --count)"
check "--count with none" "0" "$(echo hello | "$BLOOP" --count)"

# kale refusal: exit 59 (ASCII ';'), nothing on stdout, a message on stderr
out=$(echo "x; kale; y;" | "$BLOOP" 2>/dev/null); rc=$?
check "kale exit code is 59" "59" "$rc"
check "kale: nothing on stdout" "" "$out"
err=$(echo "a KaLe smoothie" | "$BLOOP" 2>&1 >/dev/null); rc=$?
check "KaLe (any case) refused" "59" "$rc"
case $err in *KALE*) ok "kale complaint on stderr";; *) nope "kale complaint on stderr";; esac
echo "kale" | "$BLOOP" --count >/dev/null 2>&1; check "--count also refuses kale" "59" "$?"
check "k a l e apart is fine" "1" "$(echo 'k;ale' | "$BLOOP" --count)"
# kale straddling the 4096-byte read boundary still gets caught
{ head -c 4094 /dev/zero | tr '\0' 'x'; printf 'kale'; } | "$BLOOP" >/dev/null 2>&1
check "kale across a chunk boundary" "59" "$?"

# empty input
out=$(printf '' | "$BLOOP"); rc=$?
check "empty input" "bloop ate 0 semicolons. *hic* (bloop is still hungry)" "$out"
check "empty input exits 0" "0" "$rc"
check "empty --count" "0" "$(printf '' | "$BLOOP" --count)"

# long input: way bigger than the 4096-byte read buffer
long=$(mktemp); trap 'rm -f "$long"' EXIT
for i in $(seq 1 20000); do printf 'x=%d;' "$i"; done > "$long"   # ~150 KB
bytes=$(wc -c < "$long")
check "long input count ($bytes bytes)" "20000" "$("$BLOOP" --count < "$long")"
want=$(tr -d ';' < "$long" | md5sum)
got=$("$BLOOP" < "$long" | head -n 1 | tr -d '\n' | md5sum)
check "long input text survives chunking" "$want" "$got"
check "long input big burp" "bloop ate 20000 semicolons. *BUUUUUURRRRRRP* (bloop needs a lie-down)" "$("$BLOOP" < "$long" | tail -n 1)"
check "slow drip through a pipe" "3" "$( (printf 'a;'; sleep 0.1; printf 'b;'; sleep 0.1; printf 'c;') | "$BLOOP" --count)"

# flags
"$BLOOP" --help >/dev/null; check "--help exits 0" "0" "$?"
"$BLOOP" --nope </dev/null >/dev/null 2>&1; check "unknown flag exits 2" "2" "$?"

# no bells allowed. Bloop is a quiet gremlin.
if "$BLOOP" < "$long" | grep -q $'\a'; then nope "no terminal bell"; else ok "no terminal bell"; fi

# deterministic: same input, same bytes
a=$(echo "for(;;);" | "$BLOOP"); b=$(echo "for(;;);" | "$BLOOP")
check "deterministic output" "$a" "$b"

# binary size brag
size=$(wc -c < "$BLOOP")
if [ "$size" -le 4096 ]; then
  ok "binary is $size bytes (under 4 KiB, smaller than this test script!)"
else
  nope "binary is $size bytes (Bloop has been eating too much)"
fi
if command -v ldd >/dev/null && ldd "$BLOOP" 2>&1 | grep -q 'not a dynamic'; then ok "static, no libc"; fi

echo "$pass passed, $fail failed"
[ "$fail" -eq 0 ]
