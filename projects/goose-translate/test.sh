#!/usr/bin/env bash
# Is it goose yet?
set -uo pipefail
here="$(cd "$(dirname "$0")" && pwd)"; pass=0; fail=0
ok() { if eval "$2"; then pass=$((pass+1)); else fail=$((fail+1)); echo "FAIL: $1"; fi; }
t="$(mktemp -d)"; trap 'rm -rf "$t"' EXIT
cat > "$t/in.html" <<'HTML'
<html><head><title>The Gift Shop</title></head><body>
<h1>Hello, World!</h1>
<p class="x">A KALE warning; "quoted" text (in brackets) and Mrs. Quireworth.</p>
<img src="g.png" alt="a goose">
<p>Run <code>make parade;</code> now; please.</p>
<script>var x = 1;</script>
</body></html>
HTML
out="$(bash "$here/goose.sh" "$t/in.html")"
bl="$(bash "$here/goose.sh" "$t/in.html" bloop)"
ok "title translated" 'grep -q "<title>Hnk Honk Honk</title>" <<<"$out"'
ok "capitals and punctuation kept" 'grep -q "<h1>Hoonk, Hoonk!</h1>" <<<"$out"'
ok "shouting stays shouting, the semicolon stays" 'grep -q "H HONK hoooonk;" <<<"$out"'
ok "opening quotes and brackets stay in front" 'grep -q "\"hooonk\" honk (hm hooooonk)" <<<"$out"'
ok "attributes kept, alt text translated" 'grep -q "src=\"g.png\"" <<<"$out" && grep -q "alt=\"h hoonk\"" <<<"$out"'
ok "class names untouched" 'grep -q "class=\"x\"" <<<"$out"'
ok "code is not translated" 'grep -q "<code>make parade;</code>" <<<"$out"'
ok "scripts are not translated" 'grep -q "var x = 1;" <<<"$out"'
ok "the stamp is added" 'grep -q "Translated into Goose" <<<"$out"'
ok "bloop mode eats every semicolon, even in code" '! grep -v "Translated into Goose" <<<"$(sed -n "/<body>/,/<\/body>/p" <<<"$bl")" | grep -q ";"'
ok "no English word longer than one letter survives in prose" '! sed "s/<[^>]*>//g" <<<"$out" | grep -v "Translated into Goose\|var x\|make parade" | grep -qiE "\b(the|gift|shop|hello|world|kale|warning|quoted|text|brackets|please)\b"'
ok "same page, same goose" '[ "$out" = "$(bash "$here/goose.sh" "$t/in.html")" ]'
echo "$pass passed, $fail failed."; [ $fail -eq 0 ] && echo "HONK."
exit $((fail > 0))
