#!/usr/bin/env bash
# A pocket preview of the memoirs, for terminals: one plate as ASCII (magick shrinks it
# to a plain-text greymap, awk turns grey into ink), then the table of contents.
#   bash projects/lift-memoirs/preview.sh [0-5]      (default 4: Gerald on the stairs)
# By Dusty.
set -euo pipefail
HERE=$(cd "$(dirname "$0")" && pwd)
N=${1:-4}
PLATE=$(ls "$HERE"/plates/plate-"$N"-*.png 2>/dev/null | head -n 1)
[ -n "$PLATE" ] || { echo "No plate $N. Try 0 to 5." >&2; exit 2; }

echo "GOING UP: The Memoirs of Lift No. 2   (Gallery CLXIV, by Dusty)"
echo "Plate $N, $(basename "$PLATE" .png | cut -d- -f3-), in ASCII:"
echo
magick "$PLATE" -resize 60x42\! -compress none -depth 8 pgm:- |
  awk 'BEGIN { ink = "@%#*+=-:. " }
       /^#/ { next }
       { for (i = 1; i <= NF; i++) v[n++] = $i }
       END { w = v[1]; h = v[2]; p = 4
             for (y = 0; y < h; y++) { line = ""
               for (x = 0; x < w; x++) { g = v[p++]; line = line substr(ink, int(g * 9 / 255) + 1, 1) }
               print "  " line } }'
echo
cat <<'EOF'
Contents
  Frontispiece   the floor indicator, needle on 2 (it is always on 2)
  Chapter I      In Which I Am Installed (1931)
  Chapter II     The Floors That Do Not Exist
  Chapter III    (Out of Order)
  Chapter IV     The Day Gerald Took the Stairs
  Chapter V      Ding.
The whole book: projects/lift-memoirs/plates/memoirs.pdf
EOF
