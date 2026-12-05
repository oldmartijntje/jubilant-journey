#!/bin/sh
# test.sh - builds a tiny fake museum in a temp dir and checks Bloop's sums.
# usage: sh test.sh ./census
set -u
BIN=${1:-./census}
case $BIN in /*) ;; *) BIN="$(pwd)/$BIN" ;; esac
T=$(mktemp -d "${TMPDIR:-/tmp}/bloop-census.XXXXXX") || exit 1
trap 'rm -rf "$T"' EXIT INT TERM
pass=0 fail=0
ok()   { pass=$((pass + 1)); printf '  ok    %s\n' "$1"; }
nope() { fail=$((fail + 1)); printf '  FAIL  %s\n' "$1"; }
check() { if eval "$2"; then ok "$1"; else nope "$1"; fi; }

# ------------------------------------------------------------ the fixture
M="$T/museum"
mkdir -p "$M/.git" "$M/node_modules/pkg" "$M/target/debug" "$M/sub/deep"

# a.js: 14 semicolons, 4 of them in quotes, 10 lines; line 4 has 3
cat > "$M/a.js" <<'EOF'
let a = 1;
let b = "x;y";
let c = 'p;q';
for (;;) { break; }
// fine;
const t = `multi;
line;`;
x;
y;
z
EOF
# b.py: 12 lines, 1 semicolon, in quotes
printf 'def f():\n    return 1\n\nprint("a;b")\n#\n#\n#\n#\n#\n#\n#\nf()\n' > "$M/b.py"
# c.c: 8 semicolons (1 in a char literal), 10 lines; line 4 has 5: the hungriest
cat > "$M/c.c" <<'EOF'
#include <stdio.h>
int main(void) {
    char s = ';';
    for (;;) { a; b; c; }
    return 0;
}
/* padding */
/* padding */
/* padding */
/* padding */
EOF
# prose: apostrophes are not strings, 2 semicolons in code, 3 lines
printf "Bloop's snack; another;\n\nend\n" > "$M/notes.md"
# a name that needs JSON escaping: quote, backslash
printf 'a;\n' > "$M/we\"ird\\name.txt"
# no trailing newline: 2 lines, 2 semicolons
printf 'x;\ny;' > "$M/sub/deep/d.go"
# all of these must be ignored
printf ';;;;\n' > "$M/.git/hook.js"
printf ';;;\n'  > "$M/node_modules/pkg/y.js"
printf ';;\n'   > "$M/target/debug/z.rs"
printf 'ab\000;;;;;;;;;;\n' > "$M/bin.dat"
ln -s a.js "$M/link.js" 2>/dev/null || true

COLUMNS=100; export COLUMNS
echo "Bloop's census tests ($BIN)"

# ------------------------------------------------------------ JSON
J=$("$BIN" --path "$M" --json)
check "--json exits 0" '[ $? -eq 0 ]'
if command -v python3 >/dev/null 2>&1; then
    "$BIN" --path "$M" --json --top 100 --min-lines 1 > "$T/all.json"
    out=$(printf '%s' "$J" | python3 -c '
import json, sys
d = json.load(sys.stdin)
ext = {e["ext"]: e for e in d["by_extension"]}
def eq(name, got, want):
    print(("ok " if got == want else "BAD ") + name + ": got %r want %r" % (got, want))
eq("files", d["files_scanned"], 6)
eq("total", d["semicolons"]["total"], 28)
eq("in_quotes", d["semicolons"]["in_quotes"], 6)
eq("in_code", d["semicolons"]["in_code"], 22)
eq("lines", d["lines"], 10 + 12 + 10 + 3 + 1 + 2)
eq("binary", d["skipped"]["binary"], 1)
eq("dirs", d["skipped"]["dirs"], 3)
eq(".js", (ext[".js"]["semicolons"], ext[".js"]["in_quotes"], ext[".js"]["lines"]), (14, 4, 10))
eq(".c", (ext[".c"]["semicolons"], ext[".c"]["in_quotes"]), (8, 1))
eq(".py", (ext[".py"]["semicolons"], ext[".py"]["in_quotes"]), (1, 1))
eq(".md", (ext[".md"]["semicolons"], ext[".md"]["in_quotes"]), (2, 0))
eq(".go", (ext[".go"]["semicolons"], ext[".go"]["lines"]), (2, 2))
eq("ext order", [e["ext"] for e in d["by_extension"]][:2], [".js", ".c"])
eq("densest", [f["path"] for f in d["densest"]], ["a.js", "c.c", "b.py"])
eq("density", d["densest"][0]["per_100_lines"], 140.0)
eq("leanest", d["leanest"]["path"], "b.py")
h = d["hungriest_line"]
eq("hot", (h["path"], h["line"], h["semicolons"], h["text"]), ("c.c", 4, 5, "for (;;) { a; b; c; }"))
d2 = json.load(open(sys.argv[1]))
eq("escaped name round-trips", "we\"ird\\name.txt" in [f["path"] for f in d2["densest"]], True)
eq("verdict", (d["verdict"]["days_of_snacks"], d["verdict"]["leftover"]), (0, 28))
' "$T/all.json" 2>&1)
    printf '%s\n' "$out" | while IFS= read -r l; do
        case $l in ok*) echo "  ok    json ${l#ok }" ;; *) echo "  FAIL  json $l" ;; esac
    done
    bad=$(printf '%s\n' "$out" | grep -vc '^ok ')
    good=$(printf '%s\n' "$out" | grep -c '^ok ')
    pass=$((pass + good)); fail=$((fail + bad))
else
    echo "  (python3 not found: skipping the deep JSON checks)"
fi
check "JSON escapes the quote+backslash file name" \
    '"$BIN" --path "$M" --json --min-lines 1 --top 9 | grep -qF '"'"'"we\"ird\\name.txt"'"'"

# ------------------------------------------------------------ text report
R=$("$BIN" --path "$M" --top 2)
check "report has a title" 'printf "%s" "$R" | grep -q "BLOOP.S SEMICOLON CENSUS"'
check "report total" 'printf "%s" "$R" | grep -q "28 semicolons"'
check "no colour when piped" '! printf "%s" "$R" | grep -q "$(printf "\033")"'
check "--top 2 lists two" '[ "$(printf "%s\n" "$R" | grep -cE "^ +[0-9]+\. ")" -eq 2 ]'
check ".js bar is 40 wide" 'printf "%s\n" "$R" | grep -E "^ +\.js " | grep -qE ";{40}$"'
check "leanest is b.py" 'printf "%s" "$R" | grep -q "b.py: 1 semicolon in 12 lines"'
check "hungriest line quoted" 'printf "%s" "$R" | grep -qF "> for (;;) { a; b; c; }"'
check "grumbles about nobody (too little evidence)" 'printf "%s" "$R" | grep -q "buffet"'
check "--feed is skipped off-TTY" '"$BIN" --path "$M" --feed | grep -q "Not a TTY"'

# ------------------------------------------------------------ odds and ends
check "finds the repo root from a subdir" \
    '[ "$(cd "$M/sub/deep" && "$BIN" --json | grep "\"root\"")" = "  \"root\": \"$M\"," ]'
mkdir "$T/empty"
check "empty museum: kale contemplated" '"$BIN" --path "$T/empty" | grep -q "considering kale"'
check "empty museum JSON has nulls" '"$BIN" --path "$T/empty" --json | grep -q "\"hungriest_line\": null"'
"$BIN" --frobnicate >/dev/null 2>&1; rc=$?
check "unknown flag exits 2" '[ $rc -eq 2 ]'
"$BIN" --path "$T/nope" >/dev/null 2>&1; rc=$?
check "missing dir exits 1" '[ $rc -eq 1 ]'
"$BIN" --top lots >/dev/null 2>&1; rc=$?
check "bad --top exits 2" '[ $rc -eq 2 ]'

echo
echo "  $pass passed, $fail failed"
[ "$fail" -eq 0 ] && echo "  Bloop is satisfied. *crunch*" || echo "  Bloop is displeased."
[ "$fail" -eq 0 ]
