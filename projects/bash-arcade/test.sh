#!/usr/bin/env bash
# Headless tests for Bloop's Bash Arcade game logic. No terminal needed.
#   bash projects/bash-arcade/test.sh
here=${BASH_SOURCE[0]%/*}; [[ $here == "${BASH_SOURCE[0]}" ]] && here=.
# shellcheck source=bloop.sh
source "$here/bloop.sh"

PASS=0 FAIL=0
ok() { # description, then a command
  local d=$1; shift
  if "$@"; then PASS=$((PASS + 1)); else FAIL=$((FAIL + 1)); echo "FAIL: $d"; fi
}
eq() { [[ $1 == "$2" ]] || { echo "   expected '$2', got '$1'" >&2; return 1; }; }

# A clean, predictable floor: no obstacles, no items, Gerald parked in a corner.
blank() {
  RANDOM=7; WRAP=0
  reset_game 20 12
  OBS=(); FOOD=(); KALE=(); GX=19 GY=0
  FOOD_COUNT=0; SAVED_KALE_LEVELS=1
}
kale_count() { (( KALE_ON )) && echo 1 || echo 0; }   # tests control the kale
KALE_ON=0

# Steps until Bloop's tail has fully unfurled
unfurl() { while (( PENDING > 0 )); do step_game; done; }

# --- movement & walls
blank
ok "spawn is at W/4,H/2"            eq "${SX[HEADI]},${SY[HEADI]}" "5,6"
step_game
ok "moves right by default"         eq "${SX[HEADI]},${SY[HEADI]}" "6,6"
hits_wall() { ! next_pos 19 3 1 0; }
ok "next_pos hits the wall"         hits_wall
WRAP=1; next_pos 19 3 1 0
ok "wrap mode comes out the left"   eq "$NX,$NY" "0,3"
next_pos 4 0 0 -1
ok "wrap mode vertical"             eq "$NX,$NY" "4,11"
WRAP=0

blank; unfurl
SX[HEADI]=19; BODY=(); for ((i=TAILI;i<=HEADI;i++)); do SX[i]=$((19 - HEADI + i)); BODY["${SX[i]},6"]=1; done
step_game
ok "wall costs a life"              eq "$LIVES,$EVENT" "2,wall"
ok "wall respawns Bloop at spawn"   eq "${SX[HEADI]},${SY[HEADI]}" "5,6"
ok "respawned tail regrows"         eq "$PENDING" "2"

# --- reversing
blank; unfurl
set_dir -1 0
ok "reverse into tail is ignored"   eq "$NDX,$NDY" "1,0"
set_dir 0 1
ok "a turn is accepted"             eq "$NDX,$NDY" "0,1"

# --- growth
blank; unfurl
len0=$((HEADI - TAILI + 1))
FOOD["$((SX[HEADI] + 1)),6"]=1
step_game
ok "semicolon scores"               eq "$SCORE,$EVENT" "1,semi"
step_game
ok "tail grows by one"              eq "$((HEADI - TAILI + 1))" "$((len0 + 1))"
step_game
ok "and stays grown"                eq "$((HEADI - TAILI + 1))" "$((len0 + 1))"

# --- kale
blank; unfurl
KALE_ON=1; len0=$((HEADI - TAILI + 1))
KALE["$((SX[HEADI] + 1)),6"]=1
step_game
ok "kale costs a life"              eq "$LIVES,$EVENT" "2,kale"
ok "kale makes Bloop shudder"       eq "$SHUDDER" "6"
ok "kale does not grow Bloop"       eq "$((HEADI - TAILI + 1))" "$len0"
ok "new kale appears elsewhere"     eq "${#KALE[@]}" "1"
ok "eaten kale is gone"             eq "${KALE[$((SX[HEADI])),6]:-}" ""
KALE_ON=0

# --- obstacles, self, goose
blank; unfurl
OBS["$((SX[HEADI] + 1)),6"]='#'
step_game
ok "exhibit collision costs a life" eq "$LIVES,$EVENT" "2,obstacle"

blank
PENDING=0; clear_snake; HEADI=4 TAILI=0
# a U shape: head at (5,5) heading down into its own body at (5,6)
SX=(6 5 4 4 5); SY=(6 6 6 5 5)
for i in 0 1 2 3 4; do BODY["${SX[i]},${SY[i]}"]=1; done
DX=0 DY=1 NDX=0 NDY=1
step_game
ok "biting own tail costs a life"   eq "$LIVES,$EVENT" "2,self"

blank
PENDING=0; clear_snake; HEADI=3 TAILI=0
# a square loop: moving into the cell the tail is leaving is fine
SX=(5 6 6 5); SY=(5 5 6 6)
for i in 0 1 2 3; do BODY["${SX[i]},${SY[i]}"]=1; done
DX=0 DY=-1 NDX=0 NDY=-1
step_game
ok "chasing your own tail is legal" eq "$LIVES,$EVENT,${SX[HEADI]},${SY[HEADI]}" "3,,5,5"

blank; unfurl
GX=$((SX[HEADI] + 1)) GY=6
step_game
ok "bumping Gerald costs a life"    eq "$LIVES,$EVENT" "2,goose"
ok "Gerald waddles off"             bash -c "(( $GX != ${SX[HEADI]} + 1 || $GY != 6 ))"

blank
for ((n = 0; n < 200; n++)); do move_goose; done
ok "Gerald never walks into walls or exhibits" bash -c "(( $GX >= 0 && $GX < 20 && $GY >= 0 && $GY < 12 ))"

# --- game over
blank; LIVES=1
OBS["$((SX[HEADI] + 1)),6"]='#'
step_game
ok "last life ends the game"        eq "$LIVES,$GAME_OVER" "0,1"
s=$SCORE; step_game
ok "nothing moves after game over"  eq "$SCORE,$EVENT" "$s,"

# --- levels
blank; unfurl
SCORE=4
FOOD["$((SX[HEADI] + 1)),6"]=1
step_game
ok "5th semicolon levels up"        eq "$LEVEL,$EVENT" "2,level"
ok "level 2 is the gift shop"       eq "${LAYOUT_NAMES[$(layout_index "$LEVEL")]}" "Gift Shop"
ok "gift shop has shelves"          bash -c "(( ${#OBS[@]} > 10 ))"
ok "speed goes up"                  bash -c "(( $(tick_ms 2) < $(tick_ms 1) ))"
ok "speed has a floor"              eq "$(tick_ms 99)" "50"
ok "layouts cycle"                  eq "$(layout_index 5)" "0"
ok "length kept across levels"      bash -c "(( $PENDING >= 3 ))"

for size in "38 16" "58 22"; do
  read -r W H <<< "$size"
  for lv in 1 2 3 4; do
    build_layout "$lv"
    ok "layout $lv (${W}x$H) keeps the spawn row clear" \
      bash -c "[[ -z '${OBS[$((W / 4)),$((H / 2))]}${OBS[$((W / 2)),$((H / 2))]}${OBS[$((W - 1)),$((H / 2))]}' ]]"
    ok "layout $lv (${W}x$H) has obstacles" bash -c "(( ${#OBS[@]} > 0 ))"
  done
done

# --- the demo AI
blank; unfurl
FOOD["$((SX[HEADI])),2"]=1
ai_choose
ok "AI turns toward the semicolon"  eq "$NDX,$NDY" "0,-1"
blank; unfurl
FOOD["$((SX[HEADI])),2"]=1
OBS["$((SX[HEADI])),5"]='#'
ai_choose
ok "AI does not turn into an exhibit" bash -c "[[ '$NDX,$NDY' != '0,-1' ]]"
blank; unfurl
SX[HEADI]=19; BODY=(); for ((i=TAILI;i<=HEADI;i++)); do SX[i]=$((19 - HEADI + i)); BODY["${SX[i]},6"]=1; done
FOOD["0,0"]=1
ai_choose
ok "AI turns away from the wall"    bash -c "[[ '$NDX,$NDY' != '1,0' ]]"

# --- a long AI run on a real floor never breaks the rules
RANDOM=3; FOOD_COUNT=3; WRAP=0
reset_game 38 16
for ((n = 0; n < 400 && !GAME_OVER; n++)); do ai_choose; step_game; done
ok "AI survives / scores something in 400 frames" bash -c "(( $SCORE > 0 ))"
ok "body map matches the snake"     eq "${#BODY[@]}" "$((HEADI - TAILI + 1))"

# --- keyboard decoding (escape sequences for the arrow keys)
for pair in $'\e[A=up' $'\e[B=down' $'\e[C=right' $'\e[D=left' $'\eOA=up' w=up a=left s=down d=right p=pause q=quit z=other; do
  read_key 1 <<< "${pair%=*}"
  ok "key ${pair%=*} -> ${pair#*=}" eq "$KEY" "${pair#*=}"
done

# --- high score
tmp=$(mktemp -d)
HOME=$tmp load_high
ok "high score dir is created"      bash -c "[[ -d '$tmp/.local/share/bloop-arcade' ]]"
SCORE=12; save_high
ok "high score is saved"            eq "$(cat "$tmp/.local/share/bloop-arcade/highscore")" "12"
SCORE=3; HOME=$tmp load_high
ok "high score is loaded"           eq "$HIGH" "12"
ok "lower score is not saved"       bash -c "! (HIGH=12 SCORE=3; source '$here/bloop.sh'; HIGH=12 SCORE=3; save_high)"
rm -rf "$tmp/.local"; chmod 500 "$tmp"
HOME=$tmp/nope load_high
ok "unwritable HOME -> memory only" eq "$HS_FILE,$HIGH" ",0"
SCORE=5; save_high
ok "memory high score still works"  eq "$HIGH" "5"
chmod 700 "$tmp"; rm -rf "$tmp"

echo "Bloop's Bash Arcade tests: $PASS passed, $FAIL failed"
(( FAIL == 0 ))
