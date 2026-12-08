#!/usr/bin/env bash
# build-html.sh [outdir]   render every page to HTML (default: ./html)
# The output is deterministic (no timestamps), so test.sh can check it is up to date.
set -euo pipefail
source "$(dirname "$0")/lib.sh"
OUT=${1:-$MANUAL_DIR/html}
mkdir -p "$OUT"

# Turn <b>name</b>(N) into a link wherever name(N) is a page we have.
link_expr=""
while read -r f; do
  n=$(page_name "$f"); s=$(page_sect "$f")
  link_expr+="s#<b>${n}</b>(${s})#<a class=\"xref\" href=\"${n}.${s}.html\"><b>${n}</b>(${s})</a>#g;"
done < <(pages)

rm -f "$OUT"/*.html
while read -r f; do
  n=$(page_name "$f"); s=$(page_sect "$f")
  groff -man -Thtml -P-l "$f" |
    sed -e '/^<!-- Creator/d; /^<!-- CreationDate/d' \
        -e '/^<!DOCTYPE/{N;s/.*/<!DOCTYPE html>/;}' \
        -e 's#^<html>$#<html lang="en">#' \
        -e 's#</head>#<link rel="stylesheet" href="manual.css">\n</head>#' \
        -e "s#<body>#<body>\n<nav class=\"back\"><a href=\"index.html\">\&larr; The Residents' Manual</a></nav>\n<main>#" \
        -e 's#</body>#</main>\n</body>#' \
        -e "$link_expr" > "$OUT/$n.$s.html"
done < <(pages)

{
  cat <<'HEAD'
<!DOCTYPE html>
<html lang="en">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<title>The Residents' Manual</title>
<link rel="stylesheet" href="manual.css">
</head>
<body class="index">
<main>
<h1>The Residents' Manual</h1>
<p class="sub">Unix manual pages for the residents of the Sandbox Museum of Questionable Software.<br>
Written in roff by Dusty, rendered by groff.</p>
<table class="pages">
HEAD
  while read -r f; do
    n=$(page_name "$f"); s=$(page_sect "$f")
    w=$(page_whatis "$f" | sed 's/&/\&amp;/g; s/</\&lt;/g; s/\\(lq/“/g; s/\\(rq/”/g; s/\\//g')
    printf '<tr><td><a href="%s.%s.html"><b>%s</b>(%s)</a></td><td>%s</td></tr>\n' "$n" "$s" "$n" "$s" "$w"
  done < <(pages)
  cat <<'FOOT'
</table>
<p class="foot">Start with <a href="museum.7.html"><b>museum</b>(7)</a>. Please do not feed the documentation to Bloop.</p>
</main>
</body>
</html>
FOOT
} > "$OUT/index.html"

cat > "$OUT/manual.css" <<'CSS'
/* The Residents' Manual: a cosy reading lamp of a stylesheet */
:root { --paper: #fbf5e9; --ink: #3b2f2a; --soft: #8a6f5c; --lamp: #e8a33d; --rule: #e6d8bf; }
@media (prefers-color-scheme: dark) {
  :root { --paper: #221c18; --ink: #efe3cf; --soft: #b89c82; --lamp: #f0b45a; --rule: #3d332b; }
}
html { background: var(--paper); color: var(--ink); }
body { margin: 0; font: 17px/1.55 Georgia, "Iowan Old Style", serif; }
main { max-width: 46rem; margin: 0 auto; padding: 1.5rem 1.25rem 4rem; }
nav.back { max-width: 46rem; margin: 0 auto; padding: 1rem 1.25rem 0; font-size: .9rem; }
a { color: inherit; text-decoration-color: var(--lamp); text-underline-offset: .2em; }
a:hover { color: var(--lamp); }
h1 { font-weight: normal; letter-spacing: .04em; text-align: left !important; border-bottom: 2px solid var(--lamp); padding-bottom: .3rem; }
h2 { font: bold .85rem/1 ui-monospace, Menlo, monospace; letter-spacing: .12em; color: var(--soft); margin-top: 2rem; }
b, pre, tt, code { font-family: ui-monospace, Menlo, Consolas, monospace; font-size: .92em; }
pre { background: color-mix(in srgb, var(--rule) 45%, transparent); padding: .5rem .8rem; border-radius: 6px; overflow-x: auto; }
hr { border: 0; border-top: 1px solid var(--rule); }
table { border-collapse: collapse; }
td { padding: .15rem .6rem .15rem 0; }
.index .sub, .foot { color: var(--soft); }
.pages td { padding: .55rem 1rem .55rem 0; border-bottom: 1px dashed var(--rule); vertical-align: top; }
.pages td:first-child { white-space: nowrap; }
.pages a { text-decoration: none; }
.pages a:hover b { color: var(--lamp); }
CSS

echo "Rendered $(pages | wc -l) pages to $OUT"
