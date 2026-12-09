#!/usr/bin/env bash
# GOING UP: The Memoirs of Lift No. 2
# An illustrated memoir in six plates, drawn with nothing but ImageMagick commands.
# Black ink, grey hatching, white paper. No colour: the lift was installed in 1931
# and does not hold with it.
#
#   bash projects/lift-memoirs/draw.sh            # redraws plates/*.png and memoirs.pdf
#   OUT=/some/dir bash projects/lift-memoirs/draw.sh   # draw somewhere else (the tests do)
#
# Every plate is one `magick` command. Read them like an engraver's notebook.
# By Dusty.
set -euo pipefail

HERE=$(cd "$(dirname "$0")" && pwd)
OUT=${OUT:-$HERE/plates}
ROMAN=${FONT:-DejaVu-Serif}
ITALIC=${ITALIC:-DejaVu-Serif-Italic}
BOLD=${BOLD:-DejaVu-Serif-Bold}
PAPER=gray97
mkdir -p "$OUT"

# A blank leaf: 600x840, a double rule round the edge and the running head.
leaf() {
  LEAF=( -size 600x840 "xc:$PAPER"
    -fill none -stroke black -strokewidth 3 -draw "rectangle 24,24 575,815"
    -strokewidth 1 -draw "rectangle 32,32 567,807"
    -draw "line 200,62 400,62"
    -stroke none -fill black -font "$ITALIC" -pointsize 12
    -gravity north -annotate +0+42 "Going Up: the Memoirs of Lift No. 2"
    -gravity south -annotate +0+40 "$1"
    -gravity northwest )
  CAPTION=()
}

# The caption under a plate: a chapter title in bold and a line or two of memoir.
caption() {
  CAPTION=( -stroke none -fill black -gravity north
    -font "$BOLD" -pointsize 19 -annotate +0+690 "$1"
    -font "$ITALIC" -pointsize 14 -interline-spacing 5 -annotate +0+724 "$2"
    -gravity northwest )
}

# Pure greyscale out, no timestamps, so the same commands draw the same pixels every time.
finish() {
  echo "  $1.png"
  FINISH=( -colorspace Gray -type Grayscale -strip
    -define png:exclude-chunks=date,time,tIME "$OUT/$1.png" )
}

echo "Drawing the memoirs of Lift No. 2 into $OUT"

# ---------------------------------------------------------------------------
# Frontispiece: the floor indicator dial, needle on 2 (it is always on 2).
# The dial's centre is the middle of the page, so the labels use gravity center.
# ---------------------------------------------------------------------------
leaf "Frontispiece"; finish "plate-0-frontispiece"
magick "${LEAF[@]}" "${CAPTION[@]}" \
  -fill black -font "$BOLD" -pointsize 58 -gravity north -annotate +0+92 "GOING UP" \
  -font "$ITALIC" -pointsize 25 -annotate +0+168 "The Memoirs of Lift No. 2" \
  -gravity northwest \
  -fill white -stroke black -strokewidth 4 -draw "path 'M 100,430 A 200,200 0 0 1 500,430 Z'" \
  -fill none -strokewidth 1 -draw "path 'M 112,430 A 188,188 0 0 1 488,430'" \
  -strokewidth 3 \
  -draw "line 130,430 150,430" -draw "line 153,335 170,345" -draw "line 215,283 225,300" \
  -draw "line 300,262 300,282" -draw "line 385,283 375,300" -draw "line 447,335 430,345" \
  -draw "line 470,430 450,430" \
  -stroke none -fill black -font "$ROMAN" -pointsize 24 -gravity center \
  -annotate -110-8 "B" -annotate -95-65 "G" -annotate -55-105 "½" -annotate +0-120 "1" \
  -annotate +55-105 "2" -annotate +95-65 "13¾" -annotate +110-8 "R" \
  -gravity northwest \
  -stroke black -strokewidth 5 -draw "line 300,430 352,340" \
  -stroke none -fill black -draw "polygon 345,336 360,327 357,346" -draw "circle 300,430 300,416" \
  -fill gray60 -draw "rectangle 100,434 500,446" \
  -fill black -font "$ROMAN" -pointsize 13 -gravity north \
  -annotate +0+470 "LIFT No. 2   ·   CAPACITY: 8 PERSONS OR 1 GOOSE" \
  -font "$ITALIC" -pointsize 20 -annotate +0+560 "as told to Dusty" \
  -pointsize 14 -annotate +0+600 "with six plates, drawn in ImageMagick commands" \
  -annotate +0+622 "Gallery CLXIV  ·  The Sandbox Museum of Questionable Software" \
  -gravity northwest \
  -stroke black -strokewidth 1 -draw "line 230,530 370,530" -draw "line 230,660 370,660" \
  -stroke none -draw "circle 300,530 300,526" -draw "circle 300,660 300,656" \
  "${FINISH[@]}"

# ---------------------------------------------------------------------------
# Plate I: the shaft, in cutaway. Brick on both sides, the car on the left of the
# pulley, the counterweight on the right, buffer springs in the pit.
# ---------------------------------------------------------------------------
leaf "Plate I"
caption "Chapter I.  In Which I Am Installed" \
  "Lowered in on a Tuesday, 1931. Going up ever since,
and also down, which nobody writes memoirs about."
finish "plate-1-installed"
magick "${LEAF[@]}" "${CAPTION[@]}" \
  -tile pattern:bricks -stroke none \
  -draw "rectangle 70,84 200,664" -draw "rectangle 400,84 530,664" +tile \
  -tile pattern:crosshatch45 -draw "rectangle 200,84 400,92" -draw "rectangle 70,664 530,676" +tile \
  -fill black \
  -draw "rectangle 70,190 200,202" -draw "rectangle 70,310 200,322" \
  -draw "rectangle 70,430 200,442" -draw "rectangle 70,550 200,562" \
  -fill white -stroke black -strokewidth 1 \
  -draw "rectangle 92,160 128,186" -draw "rectangle 92,280 128,306" \
  -draw "rectangle 92,400 128,426" -draw "rectangle 92,520 128,546" -draw "rectangle 92,630 128,656" \
  -stroke none -fill black -font "$ROMAN" -pointsize 18 \
  -annotate +104+162 "4" -annotate +104+282 "3" -annotate +104+402 "2" \
  -annotate +103+521 "1" -annotate +102+632 "G" \
  -stroke black -strokewidth 4 -draw "line 200,84 200,664" -draw "line 400,84 400,664" \
  -strokewidth 2 -draw "line 265,125 265,330" -draw "line 345,125 345,232" \
  -fill white -strokewidth 3 -draw "circle 305,125 305,85" \
  -strokewidth 1 -draw "circle 305,125 305,113" \
  -draw "line 305,85 305,165" -draw "line 265,125 345,125" \
  -draw "line 277,97 333,153" -draw "line 333,97 277,153" \
  -fill black -draw "circle 305,125 305,119" \
  -tile pattern:gray50 -strokewidth 2 -draw "rectangle 331,232 359,322" +tile \
  -fill white -strokewidth 3 -draw "rectangle 215,330 315,462" \
  -strokewidth 1 -draw "line 265,350 265,462" -draw "rectangle 222,348 308,456" \
  -draw "circle 245,380 245,370" -draw "circle 285,380 285,370" \
  -fill black -draw "polygon 258,330 272,330 265,338" \
  -fill none -strokewidth 2 \
  -draw "polyline 265,604 249,612 281,620 249,628 281,636 249,644 281,652 265,664" \
  -draw "line 249,604 281,604" \
  -fill white -stroke black -strokewidth 1 \
  -draw "rectangle 412,144 532,206" -draw "rectangle 412,294 532,336" \
  -draw "rectangle 412,394 532,416" -draw "rectangle 412,574 532,634" \
  -stroke none -fill black -font "$ITALIC" -pointsize 13 \
  -annotate +420+150 "machine room" -annotate +420+170 "(warm, smells" -annotate +420+188 "of oil and toast)" \
  -annotate +420+300 "counterweight" -annotate +420+318 "(my rival)" \
  -annotate +420+400 "me, aged 0" \
  -annotate +420+578 "the pit" -annotate +420+596 "(we don't" -annotate +420+614 "go there)" \
  -stroke black -strokewidth 1 \
  -draw "line 412,160 340,118" -draw "line 412,310 362,280" -draw "line 412,405 318,405" \
  -draw "line 412,600 286,630" \
  "${FINISH[@]}"

# ---------------------------------------------------------------------------
# Plate II: the button panel. Nine floors, a building of four. A nod to The Museum
# Lift down the corridor, which serves the same floors and plays the same muzak.
# Buttons sit on the page's middle line, so gravity center places their labels.
# ---------------------------------------------------------------------------
leaf "Plate II"
caption "Chapter II.  The Floors That Do Not Exist" \
  "I serve nine floors. The building has four.
We do not discuss this at the Christmas party."
finish "plate-2-floors"
magick "${LEAF[@]}" "${CAPTION[@]}" \
  -fill white -stroke black -strokewidth 3 -draw "roundrectangle 210,90 390,664 14,14" \
  -strokewidth 1 -draw "roundrectangle 222,102 378,652 8,8" \
  -fill gray85 -strokewidth 2 \
  -draw "circle 260,150 260,124" -draw "circle 340,150 340,124" \
  -draw "circle 260,230 260,204" -draw "circle 340,230 340,204" \
  -draw "circle 260,310 260,284" -draw "circle 340,310 340,284" \
  -draw "circle 260,390 260,364" -draw "circle 340,390 340,364" \
  -draw "circle 260,470 260,444" -fill gray40 -draw "circle 340,470 340,444" \
  -stroke none -fill black -font "$ROMAN" -pointsize 22 -gravity center \
  -annotate -40-270 "£" -annotate +40-270 "R" \
  -pointsize 18 -annotate -40-190 "13¾" -pointsize 22 -annotate +40-190 "2" \
  -annotate -40-110 "1" -annotate +40-110 "½" \
  -annotate -40-30 "G" -annotate +40-30 "B" \
  -pointsize 16 -annotate -40+50 "▼▼" -fill white -font "$BOLD" -pointsize 24 -annotate +40+50 "!" \
  -gravity northwest -stroke black -strokewidth 2 \
  -draw "line 240,540 360,540" -draw "line 240,550 360,550" -draw "line 240,560 360,560" \
  -draw "line 240,570 360,570" -draw "line 240,580 360,580" -draw "line 240,590 360,590" \
  -draw "line 240,600 360,600" \
  -stroke none -fill black -font "$ROMAN" -pointsize 9 -gravity north -annotate +0+612 "BOSSA FLOOR-A, ON A LOOP" \
  -gravity northwest -font "$ITALIC" -pointsize 13 \
  -annotate +50+132 "Gift Shop:" -annotate +50+150 "all floors" -annotate +50+168 "lead here" \
  -annotate +50+292 "the Galleries," -annotate +50+310 "a docent moth" -annotate +50+328 "asleep in a frame" \
  -annotate +50+452 "the Floor Below" -annotate +50+470 "the Floor. Something" -annotate +50+488 "down there presses" -annotate +50+506 "buttons too" \
  -annotate +410+212 "only a tram," -annotate +410+230 "clackety-clack," -annotate +410+248 "through the wall" \
  -annotate +410+292 "everything at" -annotate +410+310 "half size, text" -annotate +410+328 "included" \
  -annotate +410+452 "the alarm" -annotate +410+470 "(rings a tiny" -annotate +410+488 "bell in my heart)" \
  -stroke black -strokewidth 1 \
  -draw "line 140,150 230,150" -draw "line 160,310 230,310" -draw "line 196,470 230,470" \
  -draw "line 405,230 370,230" -draw "line 405,310 370,310" -draw "line 405,470 370,470" \
  "${FINISH[@]}"

# ---------------------------------------------------------------------------
# Plate III: Chapter III is stuck between floors. A sign on a string, and a page of
# memoir struck through by the management.
# ---------------------------------------------------------------------------
leaf "Plate III"
caption "Chapter III.  (Out of Order)" \
  "An engineer has been called. He is on his way up.
He took the stairs. Please continue to Chapter IV."
finish "plate-3-out-of-order"
magick "${LEAF[@]}" "${CAPTION[@]}" \
  -fill none -stroke black -strokewidth 2 -draw "line 300,120 180,260" -draw "line 300,120 420,260" \
  -fill gray30 -stroke none -draw "circle 300,120 300,112" \
  -fill white -stroke black -strokewidth 4 -draw "rectangle 140,260 460,470" \
  -strokewidth 1 -draw "rectangle 150,270 450,460" \
  -fill black -draw "circle 180,260 180,255" -draw "circle 420,260 420,255" \
  -stroke none -font "$BOLD" -pointsize 42 -gravity north -annotate +0+300 "OUT OF" -annotate +0+350 "ORDER" \
  -font "$ITALIC" -pointsize 15 -annotate +0+412 "stuck between floors since 1958" \
  -gravity northwest -fill gray75 \
  -draw "rectangle 110,510 490,518" -draw "rectangle 110,532 470,540" -draw "rectangle 110,554 490,562" \
  -draw "rectangle 110,576 430,584" -draw "rectangle 110,598 490,606" -draw "rectangle 110,620 360,628" \
  -stroke black -strokewidth 5 -draw "line 100,500 500,640" -draw "line 100,640 500,500" \
  "${FINISH[@]}"

# ---------------------------------------------------------------------------
# Plate IV: Baron Gerald, a goose of standing, takes the stairs. Eleven flights. He
# wears a monocle. The lift waits with its doors shut and its needle on G.
# ---------------------------------------------------------------------------
leaf "Plate IV"
caption "Chapter IV.  The Day Gerald Took the Stairs" \
  "He looked me right in the call button, and took the stairs.
All eleven flights. I have never been so insulted."
finish "plate-4-gerald"
magick "${LEAF[@]}" "${CAPTION[@]}" \
  -fill gray88 -stroke black -strokewidth 3 -draw "rectangle 70,220 250,640" \
  -strokewidth 2 -draw "line 160,220 160,640" \
  -fill white -strokewidth 3 -draw "path 'M 125,190 A 35,35 0 0 1 195,190 Z'" \
  -strokewidth 3 -draw "line 160,190 132,182" \
  -fill none -strokewidth 1 -draw "circle 270,420 270,410" \
  -fill black -stroke none -font "$ROMAN" -pointsize 10 -annotate +130+176 "G" \
  -draw "polygon 265,423 275,423 270,415" \
  -tile pattern:right45 -stroke black -strokewidth 2 \
  -draw "polygon 300,640 300,596 324,596 324,552 348,552 348,508 372,508 372,464 396,464 396,420 420,420 420,376 444,376 444,332 468,332 468,288 492,288 492,244 516,244 516,200 540,200 540,640" +tile \
  -fill none -strokewidth 3 -draw "line 300,540 540,100" \
  -strokewidth 1 \
  -draw "line 312,596 312,518" -draw "line 336,552 336,474" -draw "line 360,508 360,430" \
  -draw "line 384,464 384,386" -draw "line 480,288 480,210" -draw "line 504,244 504,166" -draw "line 528,200 528,122" \
  -fill white -stroke black -strokewidth 2 \
  -draw "polygon 410,342 424,330 432,352" \
  -draw "ellipse 450,348 28,16 0,360" \
  -draw "path 'M 468,338 C 478,328 470,310 478,298'" \
  -draw "circle 482,294 482,285" \
  -fill black -stroke none -draw "polygon 489,290 506,295 489,299" -draw "circle 484,292 484,290" \
  -fill none -stroke black -strokewidth 1 -draw "circle 484,292 484,287" -draw "line 479,293 470,318" \
  -strokewidth 2 -draw "line 444,362 440,376" -draw "line 456,362 458,376" \
  -draw "line 434,376 444,376" -draw "line 454,376 464,376" \
  -stroke none -fill black -font "$ITALIC" -pointsize 13 \
  -annotate +72+646 "Lift No. 2, doors open in" -annotate +72+662 "readiness. (Doors shut.)" \
  -annotate +336+228 "Baron Gerald," -annotate +336+244 "flight six" \
  "${FINISH[@]}"

# ---------------------------------------------------------------------------
# Plate V: the doors open on the last page. The light spills out across the floor.
# ---------------------------------------------------------------------------
leaf "Plate V"
caption "Chapter V.  Ding." \
  "Every journey ends with a ding. Mind the gap.
Thank you for travelling with Lift No. 2."
finish "plate-5-ding"
magick "${LEAF[@]}" "${CAPTION[@]}" \
  -tile pattern:gray25 -stroke none -draw "rectangle 90,176 510,620" +tile \
  -fill white -stroke black -strokewidth 4 -draw "rectangle 170,180 430,620" \
  -fill gray80 -strokewidth 2 -draw "rectangle 174,184 214,618" -draw "rectangle 386,184 426,618" \
  -fill gray92 -stroke none -draw "polygon 214,620 386,620 470,676 130,676" \
  -fill none -stroke black -strokewidth 2 -draw "line 90,620 510,620" \
  -stroke none -fill black -font "$BOLD" -pointsize 34 -gravity north -annotate +0+356 "THE END" \
  -font "$ITALIC" -pointsize 15 -annotate +0+410 "(going down)" \
  -font "$BOLD" -pointsize 30 -annotate +0+92 "DING" \
  -gravity northwest -stroke black -strokewidth 2 \
  -draw "line 240,108 222,98" -draw "line 238,124 216,124" -draw "line 240,140 222,150" \
  -draw "line 360,108 378,98" -draw "line 362,124 384,124" -draw "line 360,140 378,150" \
  -stroke none -draw "polygon 288,150 312,150 300,166" \
  "${FINISH[@]}"

# ---------------------------------------------------------------------------
# The book: all six plates bound into one slim PDF, in order.
# ---------------------------------------------------------------------------
echo "  memoirs.pdf"
magick "$OUT"/plate-*.png -compress zip -density 72 -units PixelsPerInch \
  -define pdf:title="Going Up: The Memoirs of Lift No. 2" -define pdf:author=Dusty \
  "$OUT/memoirs.pdf"
echo "Ding."
