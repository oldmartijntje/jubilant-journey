#!/usr/bin/env bash
# Hold Form FS-1(D) up to the light.
# The box marked FOR OFFICE USE ONLY is paper of red 244 (even). Something is written
# in it in red 245 (odd). Keep only the last bit of the red channel, and it shows:
# black where the paper is even, white where the ink is odd.
#
#   bash projects/dragon-fire-certificate/reveal.sh            # writes work/second-ending.png
#   bash projects/dragon-fire-certificate/reveal.sh some.png   # writes there instead
#
# The terminal gets the heading in ASCII, as a taste. The rest is in the picture.
# By Dusty.
set -euo pipefail
HERE=$(cd "$(dirname "$0")" && pwd)
FORM=${FORM:-$HERE/form.png}
DEST=${1:-$HERE/work/second-ending.png}
mkdir -p "$(dirname "$DEST")"

# The box, from draw.sh (one source of truth), two pixels in from its ruled edge.
eval "$(grep -E '^BOX_X0=' "$HERE/draw.sh")"
BOX="$((BOX_X1-BOX_X0-3))x$((BOX_Y1-BOX_Y0-3))+$((BOX_X0+2))+$((BOX_Y0+2))"

# The least significant bit of red, scaled up to full white. Nothing else changes.
magick "$FORM" -crop "$BOX" +repage -channel R -separate -fx "floor(u*255+0.5)%2" \
  -bordercolor black -border 12 -strip -define png:exclude-chunks=date,time,tIME "PNG24:$DEST"

echo "Form FS-1(D), held up to the light. In the office box, in red 245 on red 244:"
echo
# Just the heading, in ASCII (one character per two pixels across, one per pixel down).
magick "$DEST" -crop 230x60+0+0 +repage -trim +repage -crop 196x13+0+0 +repage -filter box -resize 98x13\! -compress none -depth 8 pgm:- |
  awk '/^#/ { next }
       { for (i = 1; i <= NF; i++) v[n++] = $i }
       END { w = v[1]; h = v[2]; p = 4
             for (y = 0; y < h; y++) { line = ""
               for (x = 0; x < w; x++) { g = v[p++]; line = line (g > 100 ? "#" : " ") }
               print "  " line } }'
echo
echo "The rest of the second ending is in $DEST"
