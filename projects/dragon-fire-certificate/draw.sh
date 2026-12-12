#!/usr/bin/env bash
# FORM FS-1(D): An Application for a Fire Safety Certificate, by a Dragon.
# One page, drawn with ImageMagick commands: a parchment form, a photograph of the
# applicant, the inspector's checklist, and a red stamp. That is the first ending.
#
# There is a second ending. It is in the box marked FOR OFFICE USE ONLY, which looks
# empty. It is written one shade of red away from the paper (red 245 on red 244,
# no antialiasing), so it lives in the least significant bit of the red channel.
# The eye cannot see it. reveal.sh can.
#
#   bash projects/dragon-fire-certificate/draw.sh             # redraws form.png
#   OUT=/some/dir bash projects/dragon-fire-certificate/draw.sh   # draw elsewhere (the tests do)
#
# By Dusty.
set -euo pipefail

HERE=$(cd "$(dirname "$0")" && pwd)
OUT=${OUT:-$HERE}
mkdir -p "$OUT"

SANS=DejaVu-Sans; SANSB=DejaVu-Sans-Bold; SERIF=DejaVu-Serif; SERIFB=DejaVu-Serif-Bold
HAND=DejaVu-Serif-Italic; MONO=DejaVu-Sans-Mono-Bold
PAPER='#F4E7C9'   # red 244: even. Everything hidden is drawn in red 245.
SECRET='#F5E7C9'  # one step redder. Nobody alive can tell.
INK='#3b2a1a'; BLUE='#1f3f8f'; RED='#b3121b'
W=800; H=1100
# The office box (the tests read these numbers from here, so keep them on one line each).
BOX_X0=40; BOX_Y0=880; BOX_X1=760; BOX_Y1=1060

echo "Drawing Form FS-1(D) into $OUT"

# A tick, drawn as two strokes. tick X Y
tick() { echo "line $1,$(($2+8)) $(($1+6)),$(($2+15)) line $(($1+6)),$(($2+15)) $(($1+18)),$(($2-2))"; }
# A cross. cross X Y
cross() { echo "line $1,$(($2-2)) $(($1+16)),$(($2+15)) line $(($1+16)),$(($2-2)) $1,$(($2+15))"; }

magick -size ${W}x${H} "xc:$PAPER" \
  `# ---- the page: a double rule, the brigade's crest, the title --------------------` \
  -fill none -stroke "$INK" -strokewidth 3 -draw "rectangle 16,16 783,1083" \
  -strokewidth 1 -draw "rectangle 24,24 775,1075" \
  -stroke none -fill "$INK" -font "$SANSB" -pointsize 13 -gravity north \
  -annotate +0+40 "THE MUSEUM FIRE BRIGADE  ·  DEPARTMENT OF QUESTIONABLE COMBUSTION" \
  -font "$SERIFB" -pointsize 30 -annotate +0+64 "APPLICATION FOR A" \
  -pointsize 38 -annotate +0+100 "FIRE SAFETY CERTIFICATE" \
  -font "$HAND" -pointsize 15 -annotate +0+148 "Form FS-1(D): Dragons, Wyverns and Other Warm Lizards. Write clearly. Do not singe." \
  -gravity northwest \
  -stroke "$INK" -strokewidth 2 -draw "line 40,178 760,178" -stroke none \
  `# ---- Part 1: the applicant (left), the photograph (right) -------------------------` \
  -font "$SANSB" -pointsize 15 -annotate +44+192 "PART 1. THE APPLICANT" \
  -font "$SANS" -pointsize 13 \
  -annotate +44+226 "Name" -annotate +44+266 "Species" -annotate +44+306 "Premises" \
  -annotate +44+346 "Heat output" -annotate +44+386 "Next of kin" \
  -stroke "$INK" -strokewidth 1 \
  -draw "line 130,242 500,242 line 130,282 500,282 line 130,322 500,322 line 130,362 500,362 line 130,402 500,402" \
  -stroke none -fill "$BLUE" -font "$HAND" -pointsize 19 \
  -annotate +134+218 "Smoulder (Mrs)" \
  -annotate +134+258 "Dragon, medium, green-ish" \
  -annotate +134+298 "The Cave behind the Gift Shop" \
  -annotate +134+338 "Yes" \
  -annotate +134+378 "A hoard (gold, 3 teaspoons)" \
  `# the photograph: a frame, a sky, a dragon in profile, and one scorched corner` \
  -fill white -stroke "$INK" -strokewidth 2 -draw "rectangle 530,192 760,412" \
  -fill '#cfe3ee' -stroke none -draw "rectangle 540,202 750,372" \
  -fill '#8a7a5a' -draw "rectangle 540,342 750,372" \
  -fill '#3f8f4a' -stroke '#1f4d26' -strokewidth 2 \
  -draw "polygon 640,300 700,250 730,300" \
  -draw "polygon 655,285 690,215 720,270 705,262 695,280" \
  -draw "ellipse 660,305 55,30 0,360" \
  -draw "polygon 712,300 745,270 742,282 718,316" \
  -draw "polygon 615,300 595,255 612,250 632,292" \
  -draw "polygon 596,236 606,218 608,238 polygon 608,240 620,224 618,244" \
  -draw "ellipse 590,250 28,17 0,360" \
  -draw "rectangle 628,325 640,350 rectangle 680,325 692,350" \
  -fill '#e9d27a' -stroke none -draw "ellipse 660,318 38,12 0,180" \
  -fill white -draw "circle 590,244 596,244" -fill black -draw "circle 589,244 591,246" \
  -fill '#ff9d1c' -draw "polygon 563,255 548,248 551,258 543,262 553,266 548,272 565,264" \
  -fill '#ffe066' -draw "polygon 563,257 554,256 557,261 552,265 563,262" \
  -fill '#7a7a7a' -draw "circle 600,236 603,236 circle 606,226 610,226 circle 614,214 619,214" \
  -fill '#2b1a0c' -draw "polygon 760,412 760,360 748,372 740,390 722,396 712,412" \
  -fill '#6b3b14' -draw "polygon 760,412 760,378 750,392 734,404 726,412" \
  -fill "$INK" -font "$HAND" -pointsize 11 \
  -annotate +532+418 "Photograph of applicant. Please do not" -annotate +532+432 "breathe on the camera. (She did.)" \
  -stroke "$INK" -strokewidth 2 -draw "line 40,456 760,456" -stroke none \
  `# ---- Part 2: the inspector's checklist ---------------------------------------------` \
  -font "$SANSB" -pointsize 15 -annotate +44+470 "PART 2. INSPECTOR'S CHECKLIST" \
  -font "$SANS" -pointsize 14 \
  -annotate +80+504 "Fire extinguisher on the premises" \
  -annotate +80+540 "Smoke alarm fitted and tested" \
  -annotate +80+576 "Two means of escape" \
  -annotate +80+612 "Hoard stored away from sources of heat" \
  -annotate +80+648 "No naked flames" \
  -annotate +80+684 "Applicant is not, herself, the fire" \
  -fill none -stroke "$INK" -strokewidth 1 \
  -draw "rectangle 48,504 68,524 rectangle 48,540 68,560 rectangle 48,576 68,596 rectangle 48,612 68,632 rectangle 48,648 68,668 rectangle 48,684 68,704" \
  -stroke "$BLUE" -strokewidth 3 -draw "$(tick 50 506) $(tick 50 542) $(tick 50 578)" \
  -stroke "$RED" -draw "$(cross 50 616) $(cross 50 652) $(cross 50 688)" \
  -stroke none -fill "$BLUE" -font "$HAND" -pointsize 15 \
  -annotate +400+503 "yes (dented; teeth marks)" \
  -annotate +400+539 "yes (it has not stopped)" \
  -annotate +400+575 "yes (left wing, right wing)" \
  -annotate +400+611 "the hoard IS the heat source" \
  -annotate +400+647 "see applicant" \
  -annotate +400+683 "applicant IS the fire" \
  `# ---- Part 3: remarks ------------------------------------------------------------------` \
  -fill "$INK" -font "$SANSB" -pointsize 15 -annotate +44+728 "PART 3. REMARKS" \
  -fill "$BLUE" -font "$HAND" -pointsize 14 -interline-spacing 4 \
  -annotate +48+754 "Applicant was very polite, wiped her feet and brought a cake (the cake was on fire).
Baron Gerald (a goose) attended uninvited and hissed at the extinguisher until it went off.
Bloop ate every semicolon out of Regulation 4, which now reads as one long breath.
Mayor Mittens slept through it all on the radiator. There is no radiator. It was her tail." \
  `# ---- the office box (empty, apparently) and the signature line ---------------------` \
  -fill none -stroke "$INK" -strokewidth 1 -draw "rectangle $BOX_X0,$BOX_Y0 $BOX_X1,$BOX_Y1" \
  -stroke none -fill "$INK" -font "$SANSB" -pointsize 11 -annotate +$((BOX_X0+6))+$((BOX_Y0-16)) "FOR OFFICE USE ONLY" \
  `# ---- the second ending: red 245 on red 244, no antialiasing, inside the box --------` \
  +antialias -fill "$SECRET" -font "$SANSB" -pointsize 16 -interline-spacing 9 \
  -annotate +$((BOX_X0+16))+$((BOX_Y0+24)) "THE SECOND ENDING.   At 4.12 pm the Inspector's kettle caught fire.
Smoulder breathed IN. The fire went out. The kettle was fine, and full of tea.
Re-inspected on the spot: GRANTED. Fire Safety Certificate No. 1, Class D.
The dragon is now the fire extinguisher. Do not pull her pin.
Signed: Inspector (singed); Mayor Mittens (asleep)." \
  -antialias \
  `# ---- the first ending: a red rubber stamp, slightly crooked -------------------------` \
  \( -size 380x150 xc:none -fill none -stroke "$RED" -strokewidth 6 -draw "roundrectangle 8,8 371,141 14,14" \
     -strokewidth 2 -draw "roundrectangle 18,18 361,131 10,10" -stroke none -fill "$RED" \
     -font "$SANSB" -pointsize 64 -gravity north -annotate +0+18 "REFUSED" \
     -font "$SANSB" -pointsize 16 -annotate +0+100 "REASON: THE APPLICANT IS THE FIRE" \
     -background none -rotate -12 -channel A -evaluate multiply 0.85 +channel \) \
  -gravity northwest -geometry +360+530 -composite \
  +profile '*' -set comment "Form FS-1(D). Office use only. Nothing to see here. (Hold it up to the light. The red. The last bit.)" \
  -define png:exclude-chunks=date,time,tIME "PNG24:$OUT/form.png"

echo "  form.png"
