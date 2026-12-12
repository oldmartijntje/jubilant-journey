#!/usr/bin/env bash
# Form FS-1(D) for terminals: the form in ASCII (magick shrinks it to a plain-text greymap,
# awk turns grey into ink), then the first ending, typed out for those at the back.
#   bash projects/dragon-fire-certificate/preview.sh
# By Dusty.
set -euo pipefail
HERE=$(cd "$(dirname "$0")" && pwd)

echo "FORM FS-1(D): A Dragon Applies for a Fire Safety Certificate   (Gallery CLXXXVIII, by Dusty)"
echo
magick "$HERE/form.png" -colorspace Gray -auto-level -resize 64x44\! -compress none -depth 8 pgm:- |
  awk 'BEGIN { ink = "@%#*+=-:. " }
       /^#/ { next }
       { for (i = 1; i <= NF; i++) v[n++] = $i }
       END { w = v[1]; h = v[2]; p = 4
             for (y = 0; y < h; y++) { line = ""
               for (x = 0; x < w; x++) { g = v[p++]; line = line substr(ink, int(g * 9 / 255) + 1, 1) }
               print "  " line } }'
echo
cat <<'TXT'
  Applicant      Smoulder (Mrs), a dragon, medium, green-ish
  Premises       The Cave behind the Gift Shop
  Extinguisher   yes (dented; teeth marks)
  Smoke alarm    yes (it has not stopped)
  Naked flames   see applicant
  Is the fire    yes

  REFUSED. Reason: the applicant IS the fire.

  The box marked FOR OFFICE USE ONLY is empty. Apparently.
  (If you are the Inspector: bash projects/dragon-fire-certificate/reveal.sh)
TXT
