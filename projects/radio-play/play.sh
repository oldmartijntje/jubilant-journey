#!/usr/bin/env bash
# The Night Shift Radio Play: a radio drama performed in the terminal.
# All the sound is written down. This script never rings the bell and never plays audio.
#   projects/radio-play/play.sh            # listen (about four minutes)
#   projects/radio-play/play.sh --fast     # the whole episode at once
set -euo pipefail

HERE=$(cd -- "$(dirname -- "${BASH_SOURCE[0]}")" && pwd)
EPISODE="$HERE/episode-1.script"
FAST=0 COLOR=auto MODE=perform

usage() {
  cat <<'EOF'
The Night Shift Radio Play, live from Radio Lamplight 87.3 FM.

usage: play.sh [options]

  --fast           no typewriter, no pauses (for tests and for the Basement)
  --no-color       plain text; NO_COLOR=1 does the same, and so does piping the output
  --color          colour even when piped (handy with: play.sh --color | less -R)
  --episode FILE   perform another screenplay (default: episode-1.script)
  --cast           list the characters this station knows, tab-separated
  --check          only read the screenplay and report problems
  --estimate       print how many seconds the episode lasts at normal speed
  -h, --help       this card

Screenplay format (one thing per line):
  # a comment                       @title: The Night Shift
  == SCENE ONE: THE STUDIO ==       @subtitle: Episode 1
  GERALD: honk, my good fellow      (a stage direction)
  [SFX: a goose, distantly]         [MUSIC: sinister kazoo]
  [BONK: FLUTTER]  (a moth meets the studio lamp)    [PAUSE: 2]
  Words in *asterisks* are emphasised. Mayor Mittens bans hers.
EOF
}

die() { printf 'play.sh: %s\n' "$1" >&2; exit "${2:-1}"; }

while (($#)); do
  case $1 in
    --fast) FAST=1 ;;
    --no-color | --no-colour) COLOR=0 ;;
    --color | --colour) COLOR=1 ;;
    --episode)
      (($# >= 2)) || die "--episode needs a FILE (try --help)" 2
      EPISODE=$2
      shift
      ;;
    --episode=*) EPISODE=${1#*=} ;;
    --cast) MODE=cast ;;
    --check) MODE=check ;;
    --estimate) MODE=estimate ;;
    -h | --help) usage; exit 0 ;;
    *) die "unknown option '$1' (try --help)" 2 ;;
  esac
  shift
done

if [[ $COLOR == auto ]]; then
  COLOR=1
  [[ -n ${NO_COLOR:-} ]] && COLOR=0
  [[ -t 1 ]] || COLOR=0
  [[ ${TERM:-dumb} == dumb ]] && COLOR=0
fi

# ---------------------------------------------------------------- the cast
declare -A COLOUR_OF=() VOICE_OF=() ROLE_OF=() SHORT_OF=() MOTH=()
CAST=()
cast() { # NAME colour voice short-name role [moth]
  CAST+=("$1")
  COLOUR_OF[$1]=$2 VOICE_OF[$1]=$3 SHORT_OF[$1]=$4 ROLE_OF[$1]=$5
  [[ ${6:-} == moth ]] && MOTH[$1]=1
  return 0
}
cast "ANNOUNCER" "1;36" plain "The Announcer" "the velvet voice of Radio Lamplight 87.3 FM"
cast "WICK" "1;33" plain "Wick" "night-shift host and keeper of the studio lamp"
cast "GERALD" "1;97" honk "Gerald" "a goose; speaks only in capitals"
cast "BLOOP" "1;32" nosemi "Bloop" "the gremlin; eats every semicolon it says"
cast "SIR BARTHOLOMEW WIGGLESWORTH III" "1;35" windy "Sir Bartholomew" "a moth of letters; never knowingly brief" moth
cast "MAYOR MITTENS" "1;31" ban "Mayor Mittens" "a cat in office; bans things in asterisks"
cast "DUSTY" "0;33" plain "Dusty" "a moth; methodical, bonks on schedule" moth
cast "FLUTTER" "1;95" plain "Flutter" "a moth; chaotic, bonks off schedule" moth

if [[ $MODE == cast ]]; then
  for n in "${CAST[@]}"; do printf '%s\t%s\n' "$n" "${ROLE_OF[$n]}"; done
  exit 0
fi

# ---------------------------------------------------------------- reading the screenplay
[[ -f $EPISODE ]] || die "no such episode: $EPISODE"
[[ -r $EPISODE ]] || die "cannot read episode: $EPISODE"

KIND=() ARG=() TXT=() ERRORS=()
TITLE="The Night Shift" SUBTITLE=""

err() { ERRORS+=("${EPISODE##*/}:$1: $2"); }

did_you_mean() { # a misspelt name -> the closest cast member, if any
  local want=$1 n best=""
  for n in "${CAST[@]}"; do
    [[ $n == "$want"* || $want == "$n"* || ${n:0:3} == "${want:0:3}" ]] && { best=$n; break; }
  done
  [[ -n $best ]] && printf ' Did you mean %s?' "$best"
  return 0
}

known_list() { local IFS=,; printf '%s' "${CAST[*]}" | sed 's/,/, /g'; }

re_directive='^@([a-z]+):[[:space:]]*(.*)$'
re_scene='^==[[:space:]]*(.*[^=[:space:]])[[:space:]]*==$'
re_cue='^\[([A-Za-z]+)(:[[:space:]]*(.*[^[:space:]]))?[[:space:]]*\]$'
re_speech="^([A-Z][A-Z0-9 .'-]*[A-Z0-9.]):[[:space:]]*(.*)$"
re_lower_speech="^([A-Za-z][A-Za-z0-9 .'-]*):[[:space:]]+[^[:space:]]"

lineno=0
while IFS= read -r line || [[ -n $line ]]; do
  lineno=$((lineno + 1))
  line=${line//[[:cntrl:]]/ }   # no bells, tabs or carriage returns get through
  line=${line#"${line%%[![:space:]]*}"}
  line=${line%"${line##*[![:space:]]}"}
  [[ -z $line || $line == '#'* ]] && continue

  if [[ $line =~ $re_directive ]]; then
    case ${BASH_REMATCH[1]} in
      title) TITLE=${BASH_REMATCH[2]} ;;
      subtitle) SUBTITLE=${BASH_REMATCH[2]} ;;
      *) err "$lineno" "unknown directive '@${BASH_REMATCH[1]}'. This station only knows @title: and @subtitle:." ;;
    esac
  elif [[ $line == '=='* ]]; then
    if [[ $line =~ $re_scene ]]; then
      KIND+=(scene) ARG+=("") TXT+=("${BASH_REMATCH[1]}")
    else
      err "$lineno" "a scene heading needs '==' on both ends, like: == SCENE TWO: THE DARK =="
    fi
  elif [[ $line == '('* ]]; then
    if [[ $line == *')' ]]; then
      KIND+=(direction) ARG+=("") TXT+=("${line:1:${#line}-2}")
    else
      err "$lineno" "this stage direction opens a '(' but never closes it. Put a ')' at the end of the line."
    fi
  elif [[ $line == '['* ]]; then
    if [[ $line != *']' ]]; then
      err "$lineno" "this cue opens a '[' but never closes it. Write it like: [SFX: a door, creaking]"
    elif [[ $line =~ $re_cue ]]; then
      cue=${BASH_REMATCH[1]} what=${BASH_REMATCH[3]}
      case $cue in
        SFX | MUSIC)
          if [[ -n $what ]]; then KIND+=("$cue") ARG+=("") TXT+=("$what")
          else err "$lineno" "[$cue] needs to say what it sounds like, like: [$cue: a kazoo, sinister]"; fi
          ;;
        BONK)
          if [[ -z $what ]]; then
            err "$lineno" "[BONK] needs a moth, like: [BONK: FLUTTER]"
          elif [[ -z ${MOTH[$what]:-} ]]; then
            err "$lineno" "only moths bonk into the studio lamp, and '$what' is not a moth. Moths: DUSTY, FLUTTER, SIR BARTHOLOMEW WIGGLESWORTH III."
          else KIND+=(bonk) ARG+=("$what") TXT+=(""); fi
          ;;
        PAUSE)
          if [[ -z $what || $what =~ ^[0-9]+(\.[0-9])?$ ]]; then KIND+=(pause) ARG+=("${what:-1}") TXT+=("")
          else err "$lineno" "[PAUSE] takes seconds, like: [PAUSE: 2] or [PAUSE: 0.5]"; fi
          ;;
        *) err "$lineno" "unknown cue '[$cue]'. Cues are [SFX: ...], [MUSIC: ...], [BONK: MOTH] and [PAUSE: seconds]." ;;
      esac
    else
      err "$lineno" "cannot read this cue. Write it like: [SFX: a door, creaking]"
    fi
  elif [[ $line =~ $re_speech ]]; then
    who=${BASH_REMATCH[1]} said=${BASH_REMATCH[2]}
    if [[ -z ${VOICE_OF[$who]:-} ]]; then
      err "$lineno" "unknown character '$who'.$(did_you_mean "$who") Known cast: $(known_list)."
    elif [[ -z $said ]]; then
      err "$lineno" "$who opens their mouth and nothing comes out. Give them a line after the colon."
    else
      KIND+=(speech) ARG+=("$who") TXT+=("$said")
    fi
  elif [[ $line =~ $re_lower_speech ]]; then
    err "$lineno" "speaker names go in CAPITALS, like: ${BASH_REMATCH[1]^^}: ..."
  else
    err "$lineno" "cannot tell what this is: '${line:0:40}'. Expected NAME: line, (direction), [SFX: ...], == SCENE == or # comment."
  fi
done <"$EPISODE"

((${#KIND[@]} > 0)) || err "$lineno" "the screenplay is empty. Even radio needs something to say."

if ((${#ERRORS[@]})); then
  printf 'play.sh: the screenplay has %d problem(s); the show cannot go on:\n' "${#ERRORS[@]}" >&2
  printf '  %s\n' "${ERRORS[@]}" >&2
  exit 1
fi

if [[ $MODE == check ]]; then
  printf 'ok: %s, %d cues and lines, cast all known\n' "${EPISODE##*/}" "${#KIND[@]}"
  exit 0
fi

# ---------------------------------------------------------------- styles and time
if [[ $COLOR == 1 ]]; then
  E=$'\e'
  OFF="$E[0m" BOLD="$E[1m" DIM="$E[2;3m" SCENE="$E[1;4;37m" SFX="$E[1;34m" MUSIC="$E[1;96m"
  BANNED="$E[1;7;31m" BONK="$E[1;93m" FRAME="$E[0;36m"
else
  OFF="" BOLD="" DIM="" SCENE="" SFX="" MUSIC="" BANNED="" BONK="" FRAME=""
fi
colour_of() { [[ $COLOR == 1 ]] && printf '\e[%sm' "${COLOUR_OF[$1]}"; return 0; }

# Delays in milliseconds. --fast skips them; --estimate adds them up instead.
CHAR_MS=26 DIR_MS=12 CUE_MS=34 STOP_MS=170
ELAPSED=0
SLEEP_FD=""
if [[ $MODE == perform && $FAST == 0 ]]; then
  exec {SLEEP_FD}<> <(:) || SLEEP_FD=""
fi
nap() { # ms
  ((FAST)) && return 0
  ELAPSED=$((ELAPSED + $1))
  [[ $MODE == estimate ]] && return 0
  local s
  printf -v s '%d.%03d' $(($1 / 1000)) $(($1 % 1000))
  if [[ -n $SLEEP_FD ]]; then read -rt "$s" -u "$SLEEP_FD" _ || true; else sleep "$s"; fi
}

typewrite() { # styled-text ms-per-letter; escape codes come out whole
  local s=$1 d=$2 n=${#1} i j c
  if ((FAST)) || [[ $MODE == estimate && $d == 0 ]]; then printf '%s' "$s"; return 0; fi
  for ((i = 0; i < n; i++)); do
    c=${s:i:1}
    if [[ $c == $'\e' ]]; then
      j=$i
      while ((j < n)) && [[ ${s:j:1} != m ]]; do j=$((j + 1)); done
      printf '%s' "${s:i:j-i+1}"
      i=$j
      continue
    fi
    [[ $MODE == estimate ]] || printf '%s' "$c"
    case $c in
      ' ') ;;
      [.!?]) nap $((d * 6)) ;;
      [,\;:]) nap $((d * 3)) ;;
      *) nap "$d" ;;
    esac
  done
}

# ---------------------------------------------------------------- words, voices and wrapping
WIDTH=74
EATEN=0 BREATHS=0 BONKS=0 SFX_COUNT=0 BANS=()
PLAIN_W=() STYLED_W=() VOICED=""

# Splits text into words; *starred phrases* stay one word. Fills PLAIN_W (for measuring) and STYLED_W.
words() { # text voice line-style
  local text=$1 voice=$2 ls=$3 guarded="" star=0 i c w pre inner post count=0
  PLAIN_W=() STYLED_W=()
  for ((i = 0; i < ${#text}; i++)); do
    c=${text:i:1}
    [[ $c == '*' ]] && star=$((1 - star))
    if [[ $c == ' ' && $star == 1 ]]; then guarded+=$'\x01'; else guarded+=$c; fi
  done
  local -a raw=()
  read -ra raw <<<"$guarded"
  for w in "${raw[@]}"; do
    count=$((count + 1))
    if [[ $voice == windy ]] && ((count > 1 && count % 22 == 1)); then
      BREATHS=$((BREATHS + 1))
      PLAIN_W+=("(breath)") STYLED_W+=("$DIM(breath)$OFF$ls")
    fi
    if [[ $w =~ ^([^*]*)\*([^*]+)\*(.*)$ ]]; then
      pre=${BASH_REMATCH[1]} inner=${BASH_REMATCH[2]//$'\x01'/ } post=${BASH_REMATCH[3]}
      if [[ $voice == ban ]]; then
        BANS+=("$inner")
        PLAIN_W+=("$pre$inner [BANNED]$post")
        if [[ $COLOR == 1 ]]; then STYLED_W+=("$pre$BOLD$inner$OFF$ls $BANNED[BANNED]$OFF$ls$post")
        else STYLED_W+=("$pre$inner [BANNED]$post"); fi
      else
        PLAIN_W+=("$pre*$inner*$post")
        if [[ $COLOR == 1 ]]; then STYLED_W+=("$pre$BOLD$inner$OFF$ls$post")
        else STYLED_W+=("$pre*$inner*$post"); fi
      fi
    else
      w=${w//$'\x01'/ }
      PLAIN_W+=("$w") STYLED_W+=("$w")
    fi
  done
}

# Prints PLAIN_W/STYLED_W wrapped at WIDTH, each line indented and wearing the line style.
flow() { # indent ms-per-letter line-style
  local pad lp="" ls="" i p
  printf -v pad '%*s' "$1" ''
  for i in "${!PLAIN_W[@]}"; do
    p=${PLAIN_W[i]}
    if [[ -n $lp ]] && ((${#lp} + 1 + ${#p} > WIDTH - $1)); then
      printf '%s' "$pad"; typewrite "$3$ls${3:+$OFF}" "$2"; printf '\n'
      lp="" ls=""
    fi
    if [[ -z $lp ]]; then lp=$p ls=${STYLED_W[i]}; else lp+=" $p" ls+=" ${STYLED_W[i]}"; fi
  done
  [[ -n $lp ]] && { printf '%s' "$pad"; typewrite "$3$ls${3:+$OFF}" "$2"; printf '\n'; }
  return 0
}

voice() { # NAME text -> VOICED, the text as that character says it
  local said=$2 semis
  case ${VOICE_OF[$1]} in
    honk) said=${said^^} ;;
    nosemi)
      semis=${said//[^;]/}
      EATEN=$((EATEN + ${#semis}))
      said=${said//;/}
      said=${said//  / }
      ;;
  esac
  VOICED=$said
}

BONK_LINES=(
  "flies straight into the studio lamp."
  "bonks the studio lamp, apologises to it, and bonks it again."
  "meets the studio lamp at speed. The lamp wins."
  "circles the studio lamp twice for dignity, then bonks it."
  "bonks the studio lamp so hard the bulb hums a B flat."
)

rule() { printf '%s%s%s\n' "$FRAME" "$(printf '%*s' "$WIDTH" '' | tr ' ' '~')" "$OFF"; }
centre() { # text style
  local pad=$(((WIDTH - ${#1}) / 2))
  ((pad < 0)) && pad=0
  printf '%*s%s%s%s\n' "$pad" '' "$2" "$1" "${2:+$OFF}"
}

# ---------------------------------------------------------------- the performance
perform() {
  local i kind who said cue
  rule
  centre "RADIO LAMPLIGHT 87.3 FM  *  ON AIR" "$BOLD"
  centre "$TITLE" "$BOLD"
  [[ -n $SUBTITLE ]] && centre "$SUBTITLE" "$DIM"
  rule
  printf '\n'
  nap 1200
  for i in "${!KIND[@]}"; do
    kind=${KIND[i]} who=${ARG[i]} said=${TXT[i]}
    case $kind in
      scene)
        printf '\n'
        words "== $said ==" plain "$SCENE"
        flow 0 "$CHAR_MS" "$SCENE"
        printf '\n'
        nap 900
        ;;
      direction)
        words "($said)" plain "$DIM"
        flow 8 "$DIR_MS" "$DIM"
        nap 350
        ;;
      SFX | MUSIC)
        SFX_COUNT=$((SFX_COUNT + 1))
        cue=$SFX
        [[ $kind == MUSIC ]] && cue=$MUSIC
        words "[$kind: $said]" plain "$cue"
        flow 4 "$CUE_MS" "$cue"
        nap 700
        ;;
      bonk)
        BONKS=$((BONKS + 1))
        words "*BONK.* ${SHORT_OF[$who]} ${BONK_LINES[(BONKS - 1) % ${#BONK_LINES[@]}]} (lamp bonks tonight: $BONKS)" plain "$BONK"
        flow 4 "$CUE_MS" "$BONK"
        nap 500
        ;;
      pause)
        nap "$(awk -v s="$who" 'BEGIN { printf "%d", s * 1000 }')"
        ;;
      speech)
        local before=$EATEN
        printf '  %s%s%s\n' "$(colour_of "$who")" "$who" "$OFF"
        voice "$who" "$said"
        words "$VOICED" "${VOICE_OF[$who]}" ""
        flow 6 "$CHAR_MS" ""
        if ((EATEN > before)); then
          local n=$((EATEN - before)) noun=semicolons
          ((n == 1)) && noun=semicolon
          words "(om nom: $n $noun)" plain "$DIM"
          flow 8 "$DIR_MS" "$DIM"
        fi
        nap 450
        ;;
    esac
  done
  credits
}

credits() {
  local n banned="" b
  printf '\n'
  rule
  centre "THE NIGHT SHIFT HAS BEEN PERFORMED BY" "$BOLD"
  for n in "${CAST[@]}"; do
    printf '  %s%-34s%s %s\n' "$(colour_of "$n")" "$n" "$OFF" "${ROLE_OF[$n]}"
  done
  printf '\n'
  for b in "${BANS[@]}"; do banned+="${banned:+, }$b"; done
  words "Sound effects performed: $SFX_COUNT. Lamp bonks: $BONKS. Semicolons eaten by Bloop: $EATEN. Breaths taken by Sir Bartholomew: $BREATHS. Things banned by Mayor Mittens: ${#BANS[@]}${banned:+ ($banned)}." plain "$DIM"
  flow 2 0 "$DIM"
  printf '\n'
  centre "No bells were rung and no speakers were troubled." "$DIM"
  rule
}

if [[ $MODE == estimate ]]; then
  perform >/dev/null
  printf '%d\n' $((ELAPSED / 1000))
  exit 0
fi

if [[ $COLOR == 1 ]]; then trap 'printf "\e[0m\n"; exit 130' INT; fi
perform
