#!/usr/bin/env bash
# Bloop's Bash Arcade -- steer Bloop the gremlin around the museum floor,
# eat semicolons, dodge kale and Gerald the goose. Pure bash (4+), plus stty/tput.
#
#   bash bloop.sh              play
#   bash bloop.sh --demo [N]   let the AI play for N frames (default 300)
#   bash bloop.sh --wrap       edges wrap around instead of being walls
#   bash bloop.sh --test       run the logic tests (headless)
#
# The file can be sourced: everything below "main" only runs when executed.

# ---------------------------------------------------------------- settings
MIN_COLS=40
MIN_ROWS=20
START_LIVES=3
FOOD_COUNT=3
SEMIS_PER_LEVEL=5
LAYOUT_NAMES=("Main Hall" "Gift Shop" "Cafe" "Tram Platform")
ESC=$'\e'

QUOTES=(
  "\"I regret nothing. Except the kale.\""
  "\"Semicolons are a complete breakfast.\""
  "\"The goose started it.\""
  "\"Tell the moths I was magnificent.\""
  "\"I would like to speak to the curator.\""
  "\"My tail was long. My life was short.\""
  "\"Next time I bring a fork.\""
)

# ------------------------------------------------------------ game state
# Field is W x H cells, (0,0) top-left. Keys in the maps are "x,y".
declare -gA OBS=() BODY=() FOOD=() KALE=()
declare -ga SX=() SY=()
W=40 H=16 WRAP=0
SCORE=0 LIVES=$START_LIVES LEVEL=1 HIGH=0
HEADI=0 TAILI=0 PENDING=0
DX=1 DY=0 NDX=1 NDY=0
GX=0 GY=0 GDX=1 GDY=0
TICKN=0 SHUDDER=0 GAME_OVER=0
EVENT="" MSG="" NX=0 NY=0
declare -gA DIRTY=()
FULL_REDRAW=1

dirty() { DIRTY["$1,$2"]=1; }

# next_pos X Y DX DY -> sets NX NY. Returns 1 when it would hit the outer wall
# (wall mode); in wrap mode it comes out the other side.
next_pos() {
  NX=$(( $1 + $3 )); NY=$(( $2 + $4 ))
  if (( NX < 0 || NX >= W || NY < 0 || NY >= H )); then
    (( WRAP )) || return 1
    NX=$(( (NX + W) % W )); NY=$(( (NY + H) % H ))
  fi
  return 0
}

snake_len() { echo $(( HEADI - TAILI + 1 )); }

# Is a cell empty enough to put something on it?
cell_empty() {
  local k="$1,$2"
  [[ -z ${OBS[$k]} && -z ${BODY[$k]} && -z ${FOOD[$k]} && -z ${KALE[$k]} ]] &&
    ! (( $1 == GX && $2 == GY ))
}

random_empty_cell() { # sets NX NY
  local i
  for (( i = 0; i < 2000; i++ )); do
    NX=$(( RANDOM % W )); NY=$(( RANDOM % H ))
    cell_empty "$NX" "$NY" && return 0
  done
  return 1
}

# ------------------------------------------------------------ layouts
spawn_x() { echo $(( W / 4 )); }
spawn_y() { echo $(( H / 2 )); }

put_obs() { # x y glyph
  (( $1 >= 0 && $1 < W && $2 >= 0 && $2 < H )) || return 0
  (( $2 == H / 2 )) && return 0          # the spawn row always stays clear
  OBS["$1,$2"]=$3
}

layout_index() { echo $(( ($1 - 1) % ${#LAYOUT_NAMES[@]} )); }

build_layout() { # level
  local x y idx
  OBS=()
  idx=$(layout_index "$1")
  case $idx in
    0) # Main Hall: four marble pillars
      for x in $(( W / 4 )) $(( 3 * W / 4 )); do
        for y in $(( H / 4 )) $(( 3 * H / 4 )); do put_obs "$x" "$y" O; done
      done ;;
    1) # Gift Shop: shelves with an aisle gap in the middle
      for (( x = 6; x < W - 3; x += 7 )); do
        for (( y = 1; y < H - 1; y++ )); do
          (( y >= H / 2 - 1 && y <= H / 2 + 1 )) && continue
          put_obs "$x" "$y" '#'
        done
      done ;;
    2) # Cafe: 2x2 tables on a grid
      for (( y = 1; y < H - 1; y += 4 )); do
        for (( x = 3; x < W - 3; x += 6 )); do
          put_obs "$x" "$y" o; put_obs $(( x + 1 )) "$y" o
          put_obs "$x" $(( y + 1 )) o; put_obs $(( x + 1 )) $(( y + 1 )) o
        done
      done ;;
    3) # Tram Platform: two long platforms with a gap, plus a ticket booth
      for y in $(( H / 4 )) $(( 3 * H / 4 )); do
        for (( x = 3; x < W - 3; x++ )); do
          (( x >= W / 2 - 2 && x <= W / 2 + 2 )) && continue
          put_obs "$x" "$y" '='
        done
      done
      put_obs $(( W - 4 )) 1 T; put_obs $(( W - 3 )) 1 T ;;
  esac
}

tick_ms() { # level -> milliseconds per frame
  local t=$(( 150 - ($1 - 1) * 15 ))
  (( t < 50 )) && t=50
  echo "$t"
}

kale_count() { local k=$(( 1 + $1 / 2 )); (( k > 6 )) && k=6; echo "$k"; }

# ------------------------------------------------------------ setup
clear_snake() {
  local i
  for (( i = TAILI; i <= HEADI; i++ )); do dirty "${SX[i]}" "${SY[i]}"; done
  SX=(); SY=(); BODY=()
}

# Put Bloop back at the spawn point; the tail regrows from there.
respawn_bloop() {
  local len
  len=$(snake_len)
  clear_snake
  HEADI=0 TAILI=0
  SX[0]=$(spawn_x); SY[0]=$(spawn_y)
  BODY["${SX[0]},${SY[0]}"]=1
  dirty "${SX[0]}" "${SY[0]}"
  PENDING=$(( PENDING + len - 1 ))
  DX=1 DY=0 NDX=1 NDY=0
}

place_goose() {
  dirty "$GX" "$GY"
  GX=-1 GY=-1
  local tries=0
  while random_empty_cell; do
    # keep Gerald at a polite distance from Bloop's head
    local ddx=$(( NX - SX[HEADI] )) ddy=$(( NY - SY[HEADI] ))
    (( ddx < 0 )) && ddx=$(( -ddx )); (( ddy < 0 )) && ddy=$(( -ddy ))
    if (( ddx + ddy >= 6 || ++tries > 50 )); then break; fi
  done
  GX=$NX GY=$NY
  dirty "$GX" "$GY"
}

refill_items() {
  local n
  while (( ${#FOOD[@]} < FOOD_COUNT )); do
    random_empty_cell || break
    FOOD["$NX,$NY"]=1; dirty "$NX" "$NY"
  done
  n=$(kale_count "$LEVEL")
  while (( ${#KALE[@]} < n )); do
    random_empty_cell || break
    KALE["$NX,$NY"]=1; dirty "$NX" "$NY"
  done
}

# new_floor: the layout for $LEVEL, fresh items, Bloop at spawn, Gerald somewhere.
new_floor() {
  build_layout "$LEVEL"
  FOOD=(); KALE=()
  respawn_bloop
  GX=-1 GY=-1
  place_goose
  refill_items
  FULL_REDRAW=1
}

reset_game() { # [W H]
  W=${1:-$W} H=${2:-$H}
  SCORE=0 LIVES=$START_LIVES LEVEL=1 TICKN=0 SHUDDER=0 GAME_OVER=0
  HEADI=0 TAILI=0 PENDING=2 MSG="" EVENT=""
  SX=(0); SY=(0); BODY=()
  new_floor
}

# ------------------------------------------------------------ rules
set_dir() { # dx dy -- ignored if it would reverse straight into the tail
  if (( $1 == -DX && $2 == -DY && HEADI > TAILI )); then return 1; fi
  NDX=$1 NDY=$2
}

lose_life() { # reason
  LIVES=$(( LIVES - 1 ))
  EVENT=$1
  case $1 in
    wall)     MSG="BONK! Bloop met the wall." ;;
    obstacle) MSG="Bloop walked into the exhibits. Security!" ;;
    self)     MSG="Bloop bit its own tail. Ow." ;;
    goose)    MSG="HONK! Gerald bumped Bloop." ;;
    kale)     MSG="KALE! Bloop shudders violently." ;;
  esac
  if (( LIVES <= 0 )); then LIVES=0; GAME_OVER=1; fi
}

level_up() {
  LEVEL=$(( LEVEL + 1 ))
  EVENT=level
  MSG="Level $LEVEL: the ${LAYOUT_NAMES[$(layout_index "$LEVEL")]}! Faster now."
  new_floor
}

move_goose() {
  local tries d nx ny
  local -a dirs=("1 0" "-1 0" "0 1" "0 -1")
  (( RANDOM % 4 == 0 )) && read -r GDX GDY <<< "${dirs[RANDOM % 4]}"
  for (( tries = 0; tries < 6; tries++ )); do
    if next_pos "$GX" "$GY" "$GDX" "$GDY"; then
      nx=$NX ny=$NY
      if (( nx == SX[HEADI] && ny == SY[HEADI] )); then
        lose_life goose; place_goose; return
      fi
      if [[ -z ${OBS[$nx,$ny]} && -z ${BODY[$nx,$ny]} && -z ${KALE[$nx,$ny]} && -z ${FOOD[$nx,$ny]} ]]; then
        dirty "$GX" "$GY"; GX=$nx GY=$ny; dirty "$GX" "$GY"
        (( RANDOM % 20 == 0 )) && MSG="Gerald: HONK."
        return
      fi
    fi
    d=${dirs[RANDOM % 4]}; read -r GDX GDY <<< "$d"
  done
}

# One frame of game logic. Sets EVENT to what happened (or "").
step_game() {
  local k hx hy
  EVENT=""
  (( GAME_OVER )) && return
  TICKN=$(( TICKN + 1 ))
  (( SHUDDER > 0 )) && { SHUDDER=$(( SHUDDER - 1 )); dirty "${SX[HEADI]}" "${SY[HEADI]}"; }

  DX=$NDX DY=$NDY
  hx=${SX[HEADI]} hy=${SY[HEADI]}
  if ! next_pos "$hx" "$hy" "$DX" "$DY"; then
    lose_life wall; (( GAME_OVER )) || respawn_bloop; return
  fi
  k="$NX,$NY"
  if [[ -n ${OBS[$k]} ]]; then
    lose_life obstacle; (( GAME_OVER )) || respawn_bloop; return
  fi
  if [[ -n ${BODY[$k]} ]] && ! [[ $PENDING -eq 0 && $k == "${SX[TAILI]},${SY[TAILI]}" ]]; then
    lose_life self; (( GAME_OVER )) || respawn_bloop; return
  fi
  if (( NX == GX && NY == GY )); then
    lose_life goose; (( GAME_OVER )) || { respawn_bloop; place_goose; }; return
  fi

  # move: tail first (so moving into the old tail cell is fine), then head
  if (( PENDING > 0 )); then
    PENDING=$(( PENDING - 1 ))
  else
    unset "BODY[${SX[TAILI]},${SY[TAILI]}]"
    dirty "${SX[TAILI]}" "${SY[TAILI]}"
    unset "SX[TAILI]" "SY[TAILI]"
    TAILI=$(( TAILI + 1 ))
  fi
  dirty "$hx" "$hy"
  HEADI=$(( HEADI + 1 ))
  SX[HEADI]=$NX SY[HEADI]=$NY
  BODY[$k]=1
  dirty "$NX" "$NY"

  if [[ -n ${FOOD[$k]} ]]; then
    unset "FOOD[$k]"
    SCORE=$(( SCORE + 1 )); PENDING=$(( PENDING + 1 ))
    EVENT=semi; MSG="Crunch. Semicolon #$SCORE."
    if (( SCORE % SEMIS_PER_LEVEL == 0 )); then level_up; return; fi
  elif [[ -n ${KALE[$k]} ]]; then
    unset "KALE[$k]"
    SHUDDER=6
    lose_life kale
  fi
  (( TICKN % 2 == 0 )) && move_goose
  refill_items
}

# ------------------------------------------------------------ demo AI
cell_danger() { # x y -> 0 if dangerous
  local k="$1,$2"
  [[ -n ${OBS[$k]} || -n ${KALE[$k]} ]] && return 0
  if [[ -n ${BODY[$k]} ]] && ! [[ $PENDING -eq 0 && $k == "${SX[TAILI]},${SY[TAILI]}" ]]; then return 0; fi
  local gx=$(( $1 - GX )) gy=$(( $2 - GY ))
  (( gx < 0 )) && gx=$(( -gx )); (( gy < 0 )) && gy=$(( -gy ))
  (( gx + gy <= 1 )) && return 0
  return 1
}

dist() { # x1 y1 x2 y2 -> DIST, manhattan (toroidal when wrapping)
  local dx=$(( $1 - $3 )) dy=$(( $2 - $4 ))
  (( dx < 0 )) && dx=$(( -dx )); (( dy < 0 )) && dy=$(( -dy ))
  if (( WRAP )); then
    (( W - dx < dx )) && dx=$(( W - dx )); (( H - dy < dy )) && dy=$(( H - dy ))
  fi
  DIST=$(( dx + dy ))
}

# Greedy: pick the safe direction that gets closest to the nearest semicolon,
# with a tie-breaker for cells that have more room around them.
ai_choose() {
  local best="" bestscore=999999 d dx dy x y f fx fy dmin dd free s nd ndx ndy
  local hx=${SX[HEADI]} hy=${SY[HEADI]}
  for d in "1 0" "-1 0" "0 1" "0 -1"; do
    read -r dx dy <<< "$d"
    (( dx == -DX && dy == -DY && HEADI > TAILI )) && continue
    next_pos "$hx" "$hy" "$dx" "$dy" || continue
    x=$NX y=$NY
    cell_danger "$x" "$y" && continue
    dmin=9999
    for f in "${!FOOD[@]}"; do
      fx=${f%,*} fy=${f#*,}
      dist "$x" "$y" "$fx" "$fy"; dd=$DIST
      (( dd < dmin )) && dmin=$dd
    done
    free=0
    for nd in "1 0" "-1 0" "0 1" "0 -1"; do
      read -r ndx ndy <<< "$nd"
      if next_pos "$x" "$y" "$ndx" "$ndy" && ! cell_danger "$NX" "$NY" &&
         ! (( NX == hx && NY == hy )); then free=$(( free + 1 )); fi
    done
    (( free == 0 )) && dmin=$(( dmin + 500 ))   # a dead end; only if desperate
    s=$(( dmin * 4 - free ))
    if (( s < bestscore )); then bestscore=$s best=$d; fi
  done
  if [[ -n $best ]]; then
    read -r dx dy <<< "$best"
    set_dir "$dx" "$dy"
  fi
}

# ------------------------------------------------------------ high score
HS_FILE=""
load_high() {
  local dir="${HOME:-/nonexistent}/.local/share/bloop-arcade"
  HIGH=0 HS_FILE=""
  if mkdir -p "$dir" 2>/dev/null && [[ -w $dir ]]; then
    HS_FILE="$dir/highscore"
    if [[ -r $HS_FILE ]]; then
      local v
      read -r v < "$HS_FILE"
      [[ $v =~ ^[0-9]+$ ]] && HIGH=$v
    fi
  fi
}

save_high() { # only if beaten; memory-only when HS_FILE is empty
  (( SCORE > HIGH )) || return 1
  HIGH=$SCORE
  [[ -n $HS_FILE ]] && { printf '%s\n' "$HIGH" > "$HS_FILE"; } 2>/dev/null
  return 0
}

# ============================================================ terminal side
SAVED_STTY=""
TERM_READY=0
OX=0 OY=0

term_setup() {
  SAVED_STTY=$(stty -g 2>/dev/null)
  stty -echo -icanon 2>/dev/null
  printf '%s' "$ESC[?1049h$ESC[?25l$ESC[2J"
  TERM_READY=1
}

term_restore() {
  (( TERM_READY )) || return 0
  TERM_READY=0
  printf '%s' "$ESC[0m$ESC[?25h$ESC[?1049l"
  stty sane 2>/dev/null
  [[ -n $SAVED_STTY ]] && stty "$SAVED_STTY" 2>/dev/null
}

term_size() { # sets COLS ROWS
  local s
  if s=$(stty size 2>/dev/null) && [[ $s =~ ^([0-9]+)\ ([0-9]+)$ ]]; then
    ROWS=${BASH_REMATCH[1]} COLS=${BASH_REMATCH[2]}
  else
    COLS=$(tput cols 2>/dev/null || echo 80); ROWS=$(tput lines 2>/dev/null || echo 24)
  fi
  (( COLS > 0 )) || COLS=80; (( ROWS > 0 )) || ROWS=24
}

fit_field() {
  W=$(( COLS - 2 )); (( W > 60 )) && W=60
  H=$(( ROWS - 4 )); (( H > 22 )) && H=22
  OX=$(( (COLS - W - 2) / 2 )); OY=1
}

# glyph for a cell -> G (with colour)
glyph() {
  local x=$1 y=$2 k="$1,$2"
  if (( x == SX[HEADI] && y == SY[HEADI] )); then
    if (( SHUDDER % 2 )); then G="$ESC[1;7;32m@$ESC[0m"; else G="$ESC[1;35m@$ESC[0m"; fi
  elif [[ -n ${BODY[$k]} ]]; then G="$ESC[32m;$ESC[0m"
  elif (( x == GX && y == GY )); then G="$ESC[1;37mG$ESC[0m"
  elif [[ -n ${OBS[$k]} ]]; then
    case ${OBS[$k]} in
      '#') G="$ESC[33m#$ESC[0m" ;;  o) G="$ESC[36mo$ESC[0m" ;;
      '=') G="$ESC[34m=$ESC[0m" ;;  T) G="$ESC[35mT$ESC[0m" ;;
      *)   G="$ESC[2;37mO$ESC[0m" ;;
    esac
  elif [[ -n ${FOOD[$k]} ]]; then G="$ESC[1;33m;$ESC[0m"
  elif [[ -n ${KALE[$k]} ]]; then G="$ESC[2;32mk$ESC[0m"
  else G=" "
  fi
}

hud() {
  local s hearts
  printf -v hearts '%*s' "$LIVES" ''; hearts=${hearts// /@}
  printf -v s 'SCORE %-4s LIVES %-8s LEVEL %-3s HIGH %-4s' "$SCORE" "$hearts" "$LEVEL" "$HIGH"
  printf '%s' "$ESC[1;$(( OX + 1 ))H$ESC[2K$ESC[1;37m$s$ESC[0m"
  local name="${LAYOUT_NAMES[$(layout_index "$LEVEL")]}"
  printf '%s' "$ESC[$(( OY + H + 3 ));$(( OX + 1 ))H$ESC[2K$ESC[36m[$name]$ESC[0m ${MSG:0:$(( W - ${#name} - 2 ))}"
}

full_draw() {
  local x y buf line
  buf="$ESC[2J"
  printf -v line '%*s' "$W" ''; line=${line// /-}
  buf+="$ESC[$(( OY + 1 ));$(( OX + 1 ))H+$line+"
  buf+="$ESC[$(( OY + H + 2 ));$(( OX + 1 ))H+$line+"
  for (( y = 0; y < H; y++ )); do
    buf+="$ESC[$(( OY + y + 2 ));$(( OX + 1 ))H|"
    for (( x = 0; x < W; x++ )); do glyph "$x" "$y"; buf+=$G; done
    buf+="|"
  done
  printf '%s' "$buf"
  DIRTY=(); FULL_REDRAW=0
  hud
}

draw_dirty() {
  local c x y buf=""
  for c in "${!DIRTY[@]}"; do
    x=${c%,*} y=${c#*,}
    (( x < 0 || y < 0 || x >= W || y >= H )) && continue
    glyph "$x" "$y"
    buf+="$ESC[$(( OY + y + 2 ));$(( OX + x + 2 ))H$G"
  done
  DIRTY=()
  printf '%s' "$buf"
  hud
}

render() { if (( FULL_REDRAW )); then full_draw; else draw_dirty; fi; }

now_us() { local t=${EPOCHREALTIME//[.,]/}; NOW=$(( 10#$t )); }

# read_key TIMEOUT -> KEY in {up,down,left,right,pause,quit,other}; 1 on timeout
NAPFD=""
nap() { # pure-bash sleep: wait on a pipe that never gets data
  [[ -n $NAPFD ]] || exec {NAPFD}<> <(:)
  read -rt "$1" -u "$NAPFD" _
}

read_key() {
  local k rest="" rc
  KEY=""
  IFS= read -rsn1 -t "$1" k 2>/dev/null; rc=$?
  (( rc > 128 )) && return 1            # timed out, nobody pressed anything
  if (( rc != 0 )); then nap "$1"; return 1; fi   # no keyboard (EOF/EIO): just wait
  if [[ $k == "$ESC" ]]; then
    IFS= read -rsn2 -t 0.02 rest
    case $rest in
      '[A'|OA) KEY=up ;; '[B'|OB) KEY=down ;;
      '[C'|OC) KEY=right ;; '[D'|OD) KEY=left ;;
      *) KEY=other ;;
    esac
  else
    case $k in
      w|W) KEY=up ;; s|S) KEY=down ;; a|A) KEY=left ;; d|D) KEY=right ;;
      p|P) KEY=pause ;; q|Q) KEY=quit ;; *) KEY=other ;;
    esac
  fi
  return 0
}

QUIT=0
handle_key() {
  case $KEY in
    up) set_dir 0 -1 ;; down) set_dir 0 1 ;;
    left) set_dir -1 0 ;; right) set_dir 1 0 ;;
    quit) QUIT=1 ;;
    pause)
      MSG="Paused. Bloop is pretending to be an exhibit. (p)"; hud
      while :; do
        read_key 1 || continue
        [[ $KEY == pause ]] && break
        [[ $KEY == quit ]] && { QUIT=1; break; }
      done
      MSG="Unpaused." ;;
  esac
  return 0
}

center() { # row text [plain-length]
  local len=${3:-${#2}}
  printf '%s' "$ESC[$1;$(( (COLS - len) / 2 + 1 ))H$2"
}

title_screen() {
  printf '%s' "$ESC[2J$ESC[0m"
  local r=$(( (ROWS - 16) / 2 )); (( r < 1 )) && r=1
  local -a art=(
    "    .--.   .--.    "
    "   ( o  \\_/  o )   "
    "    \\    ^    /    "
    "     |  \\_/  |  ;  "
    "    /|_______|\\    "
    "   (_/       \\_)   "
  )
  local i
  for (( i = 0; i < ${#art[@]}; i++ )); do center $(( r + i )) "$ESC[35m${art[i]}$ESC[0m" ${#art[i]}; done
  center $(( r + 7 ))  "$ESC[1;33mBLOOP'S BASH ARCADE$ESC[0m" 19
  center $(( r + 8 ))  "the Sandbox Museum of Questionable Software" 43
  center $(( r + 10 )) "eat ; (semicolons)   avoid k (kale)   avoid G (Gerald)" 54
  center $(( r + 11 )) "arrows / WASD to steer   p pause   q quit" 41
  center $(( r + 13 )) "high score: $HIGH" $(( 12 + ${#HIGH} ))
  center $(( r + 14 )) "$ESC[1mpress any key to start$ESC[0m" 22
}

game_over_screen() {
  local beat=$1 q=${QUOTES[RANDOM % ${#QUOTES[@]}]}
  local r=$(( ROWS / 2 - 4 ))
  printf '%s' "$ESC[2J"
  center "$r" "$ESC[1;31mG A M E   O V E R$ESC[0m" 17
  center $(( r + 2 )) "  (x_x)  " 9
  center $(( r + 3 )) " /|___|\\ " 9
  center $(( r + 5 )) "$ESC[35m$q$ESC[0m" ${#q}
  center $(( r + 6 )) "-- Bloop" 8
  center $(( r + 8 )) "score $SCORE   level $LEVEL   high $HIGH" $(( 25 + ${#SCORE} + ${#LEVEL} + ${#HIGH} ))
  (( beat )) && center $(( r + 9 )) "$ESC[1;33mNEW HIGH SCORE!$ESC[0m" 15
  center $(( r + 11 )) "r to play again, q to leave the arcade" 38
}

# Play one game. DEMO_FRAMES>0 means the AI drives and we stop after that many frames.
play() {
  local frames=0 deadline rem t beat=0
  reset_game "$W" "$H"
  MSG="Go, Bloop! Eat the semicolons."
  (( DEMO_FRAMES )) && MSG="DEMO: Bloop is driving itself. q to stop."
  FULL_REDRAW=1; render
  while (( !GAME_OVER && !QUIT )); do
    now_us; deadline=$(( NOW + $(tick_ms "$LEVEL") * 1000 ))
    while :; do
      if (( NO_CLOCK )); then   # bash 4: no EPOCHREALTIME, one read per frame
        printf -v t "0.%03d" "$(tick_ms "$LEVEL")"; read_key "$t" && { (( DEMO_FRAMES )) || handle_key; }
        break
      fi
      now_us; rem=$(( deadline - NOW ))
      (( rem <= 0 )) && break
      printf -v t '%d.%06d' $(( rem / 1000000 )) $(( rem % 1000000 ))
      if read_key "$t"; then
        if (( DEMO_FRAMES )); then [[ $KEY == quit ]] && QUIT=1; else handle_key; fi
        (( QUIT )) && break
      fi
    done
    (( QUIT )) && break
    (( DEMO_FRAMES )) && ai_choose
    step_game
    render
    frames=$(( frames + 1 ))
    (( DEMO_FRAMES && frames >= DEMO_FRAMES )) && break
  done
  (( QUIT )) && return
  if (( DEMO_FRAMES )); then
    (( GAME_OVER )) && { game_over_screen 0; read_key 1.5; }
    return
  fi
  save_high && beat=1
  game_over_screen "$beat"
  while :; do
    read_key 60 || continue
    case $KEY in quit) QUIT=1; return ;; esac
    [[ $KEY == other ]] && return   # r (or anything else) replays
  done
}

usage() {
  cat <<'EOF'
Bloop's Bash Arcade
  bash bloop.sh              play (arrows/WASD, p pause, q quit)
  bash bloop.sh --wrap       edges wrap around instead of being walls
  bash bloop.sh --demo [N]   the AI plays for N frames (default 300)
  bash bloop.sh --seed N     fix the random seed
  bash bloop.sh --test       run the logic tests
EOF
}

main() {
  DEMO_FRAMES=0
  while (( $# )); do
    case $1 in
      --demo) DEMO_FRAMES=300
              if [[ ${2:-} =~ ^[0-9]+$ ]]; then DEMO_FRAMES=$2; shift; fi ;;
      --wrap) WRAP=1 ;;
      --seed) RANDOM=${2:-1}; shift ;;
      --test) local here=${BASH_SOURCE[0]%/*}; [[ $here == "${BASH_SOURCE[0]}" ]] && here=.; exec bash "$here/test.sh" ;;
      -h|--help) usage; return 0 ;;
      *) echo "Bloop does not understand '$1'." >&2; usage >&2; return 2 ;;
    esac
    shift
  done
  if (( BASH_VERSINFO[0] < 4 )); then echo "Bloop needs bash 4 or newer." >&2; return 1; fi
  if ! [[ -t 0 && -t 1 ]]; then echo "Bloop needs a real terminal (try --test for headless)." >&2; return 1; fi
  term_size
  if (( COLS < MIN_COLS || ROWS < MIN_ROWS )); then
    echo "Bloop needs a bigger room (at least ${MIN_COLS}x${MIN_ROWS}, you have ${COLS}x${ROWS})." >&2
    return 1
  fi
  NO_CLOCK=0
  [[ -n ${EPOCHREALTIME:-} ]] || { NO_CLOCK=1; now_us() { NOW=0; }; }

  fit_field
  load_high
  # When started in a background process group (e.g. under `timeout`), touching
  # the tty would stop us with SIGTTOU/SIGTTIN; ignoring them lets stty work.
  trap '' TTOU TTIN
  trap term_restore EXIT
  trap 'exit 130' INT
  trap 'exit 143' TERM
  trap 'FULL_REDRAW=1' WINCH
  term_setup

  if (( DEMO_FRAMES )); then
    play
    return 0
  fi
  title_screen
  while :; do read_key 60 && break; done
  [[ $KEY == quit ]] && return 0
  while (( !QUIT )); do play; done
}

if [[ ${BASH_SOURCE[0]} == "$0" ]]; then
  main "$@"
fi
