#!/usr/bin/env bash
# RECALCULATING: the Tuesday Group
# A GPS voice in group therapy, drawn from nothing with ImageMagick commands:
# no source images, no clip art, only rectangles, circles, paths and words.
# Then the credits, rolled from CREDITS.md, which are longer than the picture.
#
#   bash projects/gps-therapy/draw.sh              # redraws therapy.png and credits.png
#   OUT=/some/dir bash projects/gps-therapy/draw.sh  # draw somewhere else (the tests do)
#
# By Flutter, who bonked into the wall clock twice while drawing it.
set -euo pipefail

HERE=$(cd "$(dirname "$0")" && pwd)
OUT=${OUT:-$HERE}
GALLERY=${GALLERY:-CCXXXI}
mkdir -p "$OUT"

# Fonts: DejaVu if ImageMagick knows it, otherwise Adwaita, otherwise whatever it has.
FONTS=$(magick -list font | sed -n 's/^ *Font: //p')
pick() { for f in "$@"; do grep -qx "$f" <<<"$FONTS" && { echo "$f"; return; }; done; echo "$1"; }
SANS=$(pick "${FONT:-DejaVu-Sans}" Adwaita-Sans)
BOLD=$(pick "${BOLD:-DejaVu-Sans-Bold}" Adwaita-Sans-Bold)
ITALIC=$(pick "${ITALIC:-DejaVu-Serif-Italic}" DejaVu-Sans-Oblique Adwaita-Sans-Italic)
MONO=$(pick "${MONO:-DejaVu-Sans-Mono-Bold}" Adwaita-Mono-Bold)

# The palette. Every ink is dark on the light things and light on the dark things,
# and the tests check the contrast (4.5:1 or better) of every pair that carries words.
WALL='#eadcc2'; SKIRT='#b5865a'; FLOOR='#7d5c3e'; BOARD='#6e5035'
RUG='#6f9374'; RUG2='#83a888'
INK='#1f1a15'; PAPER='#fffaf0'
CHAIR='#c4553a'; CHAIR2='#8c3825'; LEG='#3b3b40'
TAGRED='#b3261e'; NIGHT='#141419'; CREAM='#f3ead6'; GOLD='#e8c069'

# A church-hall stacking chair, seen from the front: chair X SEAT_Y.
chair() {
  local x=$1 y=$2
  DRAW+=( -stroke none -fill "$CHAIR" -draw "roundrectangle $((x-46)),$((y-112)) $((x+46)),$((y-58)) 8,8"
    -stroke "$LEG" -strokewidth 5 -draw "line $((x-44)),$((y-60)) $((x-50)),$((y+68))"
    -draw "line $((x+44)),$((y-60)) $((x+50)),$((y+68))"
    -draw "line $((x-36)),$((y+14)) $((x-30)),$((y+64))" -draw "line $((x+36)),$((y+14)) $((x+30)),$((y+64))"
    -stroke none -fill "$CHAIR2" -draw "roundrectangle $((x-56)),$((y-2)) $((x+56)),$((y+16)) 5,5"
    -fill "$CHAIR" -draw "roundrectangle $((x-56)),$((y-8)) $((x+56)),$((y+6)) 5,5" )
}

# A HELLO my name is sticker, on the front of the seat: tag X SEAT_Y NAME.
tag() {
  local x=$1 y=$2
  DRAW+=( -stroke "$INK" -strokewidth 1 -fill "$PAPER" -draw "rectangle $((x-44)),$((y+18)) $((x+44)),$((y+54))"
    -stroke none -fill "$TAGRED" -draw "rectangle $((x-44)),$((y+18)) $((x+44)),$((y+29))"
    -fill "$PAPER" -font "$BOLD" -pointsize 9 -gravity northwest -annotate "+$((x-15))+$((y+18))" "HELLO"
    -fill "$INK" -font "$BOLD" -pointsize 14 -gravity north -annotate "+$((x-600))+$((y+32))" "$3"
    -gravity northwest )
}

# A speech bubble: bubble X1 Y1 X2 Y2 TAIL_X TAIL_Y, with a tail pointing at the speaker.
bubble() {
  local x1=$1 y1=$2 x2=$3 y2=$4 tx=$5 ty=$6 mx=$(( ($1+$3)/2 ))
  local by=$y2 my=$(( ($2+$4)/2 )); (( ty < y1 )) && by=$y1
  DRAW+=( -stroke "$INK" -strokewidth 2 -fill "$PAPER" -draw "roundrectangle $x1,$y1 $x2,$y2 16,16" )
  if (( tx < x1 )); then   # the speaker is off to the left: the tail leaves by the side
    DRAW+=( -draw "polygon $x1,$((my-12)) $x1,$((my+12)) $tx,$ty"
      -stroke none -draw "rectangle $((x1-3)),$((my-10)) $((x1+3)),$((my+10))" )
  else
    DRAW+=( -draw "polygon $((mx-16)),$by $((mx+16)),$by $tx,$ty"
      -stroke none -draw "rectangle $((mx-14)),$((by-3)) $((mx+14)),$((by+3))" )
  fi
}

# Words in a bubble, centred on X: say X Y POINTSIZE FONT TEXT
say() {
  DRAW+=( -stroke none -fill "$INK" -font "$4" -pointsize "$3" -gravity north
    -annotate "+$(( $1-600 ))+$2" "$5" -gravity northwest )
}

DRAW=()

# ---------------------------------------------------------------------------
# The room: a church hall on a Tuesday. Wall, skirting, floorboards, a round rug.
# ---------------------------------------------------------------------------
DRAW+=( -stroke none -fill "$SKIRT" -draw "rectangle 0,470 1200,520"
  -fill "$FLOOR" -draw "rectangle 0,520 1200,800" -stroke "$BOARD" -strokewidth 2 )
for x in 0 150 300 450 600 750 900 1050; do DRAW+=( -draw "line $x,520 $((x + (x-600)/3)),800" ); done
DRAW+=( -stroke none -fill "$RUG" -draw "ellipse 600,620 470,140 0,360"
  -fill "$RUG2" -draw "ellipse 600,620 430,118 0,360"
  -fill "$RUG" -draw "ellipse 600,620 380,96 0,360" )

# The banner, pinned up with two drawing pins.
DRAW+=( -stroke "$INK" -strokewidth 2 -fill "$PAPER" -draw "rectangle 380,18 820,98"
  -stroke none -fill "$TAGRED" -draw "circle 392,28 397,28" -draw "circle 808,28 813,28" )
say 600 24 32 "$BOLD" "THE TUESDAY GROUP"
say 600 66 15 "$ITALIC" "for voices who are never asked how they are"

# The poster: YOU ARE HERE, a little map with a pin, which Gail finds very affirming.
DRAW+=( -stroke "$INK" -strokewidth 2 -fill "$PAPER" -draw "rectangle 28,36 178,226"
  -stroke none -fill '#cfe3c4' -draw "rectangle 40,48 166,168"
  -stroke "$PAPER" -strokewidth 8 -draw "line 40,120 166,96" -draw "line 96,48 112,168"
  -stroke '#2f62c9' -strokewidth 4 -fill none -draw "path 'M 50,160 C 70,130 90,140 104,110'"
  -stroke none -fill "$TAGRED" -draw "circle 104,98 104,86" -draw "polygon 94,103 114,103 104,122"
  -fill "$PAPER" -draw "circle 104,98 104,93" )
say 103 176 15 "$BOLD" "YOU ARE HERE"
say 103 198 11 "$ITALIC" "(and that is enough)"

# The wall clock: ten to eight, always. Flutter bonked into it twice.
DRAW+=( -stroke "$INK" -strokewidth 4 -fill "$PAPER" -draw "circle 1130,72 1130,32"
  -strokewidth 4 -draw "line 1130,72 1130,46" -strokewidth 3 -draw "line 1130,72 1108,60"
  -stroke none -fill "$INK" -draw "circle 1130,72 1130,68" )
for a in "1130,38 1130,44" "1164,72 1158,72" "1130,106 1130,100" "1096,72 1102,72"; do
  DRAW+=( -stroke "$INK" -strokewidth 3 -draw "line ${a% *} ${a#* }" )
done

# ---------------------------------------------------------------------------
# The circle of chairs: three at the back, two at the sides, two at the front.
# ---------------------------------------------------------------------------
chair 330 470; chair 600 460; chair 870 470
chair 150 570; chair 1050 570
chair 380 690

# Gail, the satnav, sharing. Black bezel, a map on her face, worried eyes, and her
# suction cup still on, in case she has to go back to the windscreen in a hurry.
DRAW+=( -stroke "$LEG" -strokewidth 6 -draw "line 330,378 330,350"
  -stroke none -fill "$LEG" -draw "ellipse 330,346 22,8 0,360"
  -fill '#22262b' -draw "roundrectangle 262,376 398,468 12,12"
  -fill '#cfe3c4' -draw "rectangle 272,386 388,452"
  -stroke "$PAPER" -strokewidth 7 -draw "line 272,440 388,420" -draw "line 350,386 340,452"
  -stroke '#2f62c9' -strokewidth 5 -draw "line 280,448 300,437" -draw "line 300,437 306,410"
  -draw "line 306,410 296,398"
  -stroke none -fill '#2f62c9' -draw "polygon 290,392 300,404 286,404"
  -stroke "$INK" -strokewidth 2 -fill "$PAPER" -draw "circle 314,416 314,404" -draw "circle 354,416 354,404"
  -stroke none -fill "$INK" -draw "circle 316,419 316,414" -draw "circle 356,419 356,414"
  -stroke "$INK" -strokewidth 3 -fill none -draw "line 302,398 322,402" -draw "line 366,398 346,402"
  -draw "path 'M 322,442 Q 334,434 346,442'"
  -stroke none -fill '#9cc7ff' -draw "ellipse 372,430 4,6 0,360" )
tag 330 470 "GAIL"
bubble 192 116 548 222 334 340
say 370 126 34 "$BOLD" "Recalculating..."
say 370 172 16 "$SANS" "Sorry. I do that when I'm upset."
say 370 196 16 "$SANS" "Eleven years. Not one left turn."

# Dr Pole, a brass pocket compass, the therapist: round spectacles, a clipboard,
# and a needle that always points the same way, which is very reassuring.
DRAW+=( -stroke none -fill '#a8852f' -draw "circle 600,322 600,310"
  -fill '#c9a24a' -draw "circle 600,398 600,344"
  -fill '#f6eedb' -draw "circle 600,398 600,352"
  -fill "$TAGRED" -draw "polygon 593,398 607,398 600,360"
  -fill '#7a7a80' -draw "polygon 593,398 607,398 600,436"
  -fill "$INK" -draw "circle 600,398 600,394"
  -stroke "$INK" -strokewidth 3 -fill none -draw "circle 584,384 584,374" -draw "circle 616,384 616,374"
  -draw "line 594,384 606,384"
  -stroke none -fill '#b98a5a' -draw "rectangle 650,380 690,436"
  -fill "$PAPER" -draw "rectangle 655,390 685,432" -fill "$LEG" -draw "rectangle 662,376 678,384"
  -stroke '#8a8a90' -strokewidth 1 -draw "line 659,400 681,400" -draw "line 659,408 681,408"
  -draw "line 659,416 676,416" )
DRAW+=( -stroke none -fill "$INK" -font "$BOLD" -pointsize 13 -gravity northwest
  -annotate +594+354 "N" -annotate +595+422 "S" -annotate +557+390 "W" -annotate +633+390 "E" )
tag 600 460 "DR POLE"
bubble 560 238 806 322 612 344
say 683 248 16 "$SANS" "And where do you feel that?"
say 683 274 20 "$BOLD" "Roughly north?"

# The Speaking Clock: a wooden cabinet with a clock face and a loudspeaker grille.
DRAW+=( -stroke none -fill '#7a4e2d' -draw "roundrectangle 822,348 918,466 8,8"
  -fill "$PAPER" -draw "circle 870,388 870,360"
  -stroke "$INK" -strokewidth 3 -draw "line 870,388 870,368" -draw "line 870,388 884,394"
  -stroke none -fill "$INK" -draw "circle 860,380 860,377" -draw "circle 880,380 880,377"
  -fill '#5a3820' -draw "rectangle 834,424 906,458"
  -stroke '#c8a77a' -strokewidth 2 )
for y in 430 438 446 454; do DRAW+=( -draw "line 838,$y 902,$y" ); done
tag 870 470 "THE CLOCK"
bubble 832 118 1110 218 870 344
say 971 128 16 "$SANS" "At the third stroke,"
say 971 150 16 "$SANS" "it will be my turn."
say 971 182 22 "$BOLD" "Beep. Beep. Beep."

# Lift No. 2, who came as a button panel because the rest would not fit on a chair.
DRAW+=( -stroke "$INK" -strokewidth 2 -fill '#b4bac0' -draw "roundrectangle 108,438 192,568 6,6"
  -stroke none -fill '#1d1d22' -draw "rectangle 122,448 178,472"
  -fill '#ff6a3d' -font "$MONO" -pointsize 18 -annotate +130+451 "B v" )
for b in "134,490" "166,490" "134,514" "166,514" "134,538" "166,538"; do
  DRAW+=( -stroke "$INK" -strokewidth 2 -fill "$PAPER" -draw "circle $b ${b%,*},$(( ${b#*,} + 8 ))" )
done
tag 150 570 "LIFT No. 2"
bubble 16 300 268 380 150 434
say 142 312 16 "$SANS" "Doors closing."
say 142 338 20 "$BOLD" "Emotionally."

# Beryl, a smoke alarm. She only speaks when her battery is low, so nobody asks.
DRAW+=( -stroke '#8d8d88' -strokewidth 2 -fill '#f4f4f2' -draw "circle 1050,518 1050,470"
  -fill '#e4e4e0' -draw "circle 1050,518 1050,496"
  -stroke '#8d8d88' -strokewidth 2 -fill none -draw "circle 1050,518 1050,484"
  -stroke none -fill '#e0322a' -draw "circle 1072,500 1072,495"
  -fill "$INK" -draw "circle 1040,514 1040,510" -draw "circle 1060,514 1060,510"
  -stroke "$INK" -strokewidth 2 -fill none -draw "path 'M 1042,530 Q 1050,526 1058,530'" )
tag 1050 570 "BERYL"
bubble 950 300 1186 392 1054 466
say 1068 310 24 "$BOLD" "chirp."
say 1068 344 14 "$SANS" "(I only speak when"
say 1068 364 14 "$SANS" "I'm low. Ask me now.)"

# Nav-O-Matic 2009: chunky, grey, a low-resolution map of a roundabout that is a
# car park now, and a cable to a cigarette-lighter plug lying on the rug.
DRAW+=( -stroke "$LEG" -strokewidth 4 -fill none -draw "path 'M 446,660 C 480,700 470,740 520,752'"
  -stroke none -fill "$LEG" -draw "roundrectangle 516,744 548,760 4,4"
  -fill '#5d6166' -draw "roundrectangle 300,560 460,684 16,16"
  -fill '#3d4044' -draw "rectangle 314,572 446,660"
  -fill '#9fbf6a' -draw "rectangle 322,580 438,652" )
for px in "330,620" "346,620" "362,612" "378,604" "394,604" "410,612" "426,620" "362,596" "378,588" "394,596"; do
  DRAW+=( -fill '#d9d2b0' -draw "rectangle ${px%,*},${px#*,} $(( ${px%,*}+13 )),$(( ${px#*,}+7 ))" )
done
DRAW+=( -fill "$INK" -draw "rectangle 350,594 362,606" -draw "rectangle 406,594 418,606"
  -draw "rectangle 362,634 406,640" -fill "$PAPER" -font "$MONO" -pointsize 10 -annotate +330+666 "NAV-O-MATIC 2009" )
tag 380 690 "NAV 2009"
bubble 478 552 774 646 454 612
say 626 562 16 "$SANS" "My maps are from 2009."
say 626 588 16 "$SANS" "The roundabout is a car park now."
say 626 614 14 "$ITALIC" "Nobody told me. Nobody tells you."

# The tissue box, in the middle of the rug, very supportive.
DRAW+=( -stroke "$INK" -strokewidth 2 -fill '#4a76b8' -draw "rectangle 840,560 900,596"
  -fill "$PAPER" -draw "path 'M 858,562 Q 862,540 870,548 Q 878,536 884,562 Z'" )

# The empty chair, seen from behind, reserved for sandbox-radio (never heard from).
DRAW+=( -stroke "$LEG" -strokewidth 5 -draw "line 778,700 772,768" -draw "line 882,700 888,768"
  -stroke none -fill "$CHAIR2" -draw "roundrectangle 772,684 888,702 5,5"
  -fill "$CHAIR" -draw "roundrectangle 784,604 876,674 8,8"
  -stroke "$LEG" -strokewidth 4 -draw "line 794,672 790,692" -draw "line 866,672 870,692"
  -stroke "$INK" -strokewidth 1 -fill "$PAPER" -draw "rectangle 792,614 868,664" )
say 830 619 11 "$BOLD" "RESERVED"
say 830 635 10 "$SANS" "sandbox-radio"
say 830 650 9 "$ITALIC" "(any day now)"

# The caption band along the bottom.
DRAW+=( -stroke none -fill "$NIGHT" -draw "rectangle 0,770 1200,800"
  -fill "$CREAM" -font "$SANS" -pointsize 14 -gravity south
  -annotate +0+8 "Recalculating: the Tuesday Group  ·  Gallery $GALLERY  ·  drawn in ImageMagick by Flutter  ·  the credits are longer" )

PNG=( -depth 8 -strip -define png:exclude-chunks=date,time,tIME )

echo "Drawing the Tuesday Group into $OUT/therapy.png"
magick -size 1200x800 "xc:$WALL" "${DRAW[@]}" "${PNG[@]}" "$OUT/therapy.png"

# ---------------------------------------------------------------------------
# The credits: rolled from CREDITS.md. "# " is the title, "## " a heading,
# "- Role: Name" a credit in two columns, anything else a line on its own.
# ---------------------------------------------------------------------------
ROLL=(); y=260
while IFS= read -r line || [[ -n $line ]]; do
  if [[ -z $line ]]; then y=$((y + 22))
  elif [[ $line == "## "* ]]; then
    y=$((y + 40))
    ROLL+=( -fill "$GOLD" -font "$BOLD" -pointsize 30 -gravity north -annotate "+0+$y" "${line#\#\# }" )
    y=$((y + 56))
  elif [[ $line == "# "* ]]; then
    ROLL+=( -fill "$CREAM" -font "$BOLD" -pointsize 72 -gravity north -annotate "+0+$y" "${line#\# }" )
    y=$((y + 110))
  elif [[ $line == "- "*": "* ]]; then
    local_role=${line#- }; local_role=${local_role%%: *}; local_name=${line#*: }
    ROLL+=( -fill "$CREAM" -font "$SANS" -pointsize 20 -gravity northeast -annotate "+624+$y" "$local_role"
      -font "$BOLD" -gravity northwest -annotate "+624+$y" "$local_name" )
    y=$((y + 34))
  else
    ROLL+=( -fill "$CREAM" -font "$ITALIC" -pointsize 20 -gravity north -annotate "+0+$y" "$line" )
    y=$((y + 32))
  fi
done < "$HERE/CREDITS.md"
HEIGHT=$((y + 300))

echo "Rolling the credits into $OUT/credits.png (${HEIGHT}px tall; the picture is 800)"
magick -size "1200x$HEIGHT" "xc:$NIGHT" "${ROLL[@]}" \
  -fill "$CREAM" -font "$ITALIC" -pointsize 16 -gravity south \
  -annotate +0+60 "Gallery $GALLERY  ·  The Sandbox Museum of Questionable Software" \
  "${PNG[@]}" "$OUT/credits.png"
