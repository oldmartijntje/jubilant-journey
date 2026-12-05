#!/usr/bin/env bash
# build.sh  engross the Charter: charter.pdf (typeset) and charter.txt
# (terminal edition). Deterministic: two builds give identical bytes.
set -euo pipefail
cd "$(dirname "$0")"

# gropdf stamps /CreationDate from the clock unless SOURCE_DATE_EPOCH is
# set. We fix it to the day of signing, 2026-12-05T00:00:00Z, and pin the
# zone and locale so nothing else drifts. The printed date comes from .ND
# in charter.ms, not from the clock.
export SOURCE_DATE_EPOCH=1796428800 TZ=UTC LC_ALL=C.UTF-8

# -k preconv (UTF-8 source), -t tbl, -e eqn, -p pic, -ms the ms macros.
GROFF=(groff -k -t -e -p -ms -ww)

"${GROFF[@]}" -Tpdf charter.ms > charter.pdf.tmp
mv charter.pdf.tmp charter.pdf

# Terminal edition: -P-c gives old-style overstrike, col -bx then strips
# it to plain text, so the .txt has no escape codes at all.
"${GROFF[@]}" -Tutf8 -P-c charter.ms | col -bx > charter.txt.tmp
mv charter.txt.tmp charter.txt

echo "engrossed: charter.pdf ($(wc -c < charter.pdf) bytes), charter.txt ($(wc -l < charter.txt) lines)"
