#!/usr/bin/env bash
# The Royal Petitions Office, Gallery CXLV of the Sandbox Museum of Questionable Software.
# Kept, with great ceremony, by Sir Bartholomew Wigglesworth III, Clerk of Petitions.
#
#   ./petition.sh                 petition the Crown (whiptail dialogs; plain prompts without whiptail)
#   ./petition.sh --decree SEED   print the decree for SEED, no dialogs, then leave
#   ./petition.sh --sample        print a decree for a seed of the Crown's choosing
#   ./petition.sh --save          also file the decree in this folder's decrees/ (any mode)
#   ./petition.sh --help
#
# NO_COLOR is honoured. PETITIONS_NO_WHIPTAIL=1 insists on the plain prompts.
set -uo pipefail

HERE=$(cd -- "$(dirname -- "${BASH_SOURCE[0]}")" && pwd)
W=60          # the width of the parchment, inside the frame

# --------------------------------------------------------------------------------------------
# The registers of the Office
# --------------------------------------------------------------------------------------------
PET_KEYS=(goose soup semicolons knighthood lamp trifle)
declare -A PET_MENU=(
  [goose]="A grievance against Baron Gerald the goose"
  [soup]="A request that Mayor Mittens un-ban soup"
  [semicolons]="A plea for more semicolons for Bloop the gremlin"
  [knighthood]="A knighthood for a moth"
  [lamp]="Leave to bonk the porch lamp after curfew"
  [trifle]="A second helping of the Royal Trifle"
)
declare -A PET_PHRASE=(
  [goose]="redress of a grievance against Baron Gerald, a goose of this parish"
  [soup]="the lifting of Mayor Mittens' ban upon soup, all soups, and the word 'soup'"
  [semicolons]="a further allowance of semicolons for Bloop the gremlin, its last having been eaten"
  [knighthood]="the elevation of a moth to the rank of Knight of the Lampshade"
  [lamp]="leave to bonk the porch lamp after curfew, softly, and only a little"
  [trifle]="a second helping of the Royal Trifle, the first having been 'mostly custard'"
)
declare -A PET_GRANTED=(
  [goose]="Baron Gerald is to apologise in writing. As Gerald cannot write, he is to honk once, quietly, in the petitioner's general direction."
  [soup]="Soup is restored to the Sandbox. Mayor Mittens may glare at it, but may not knock it off the table."
  [semicolons]="Bloop shall receive twelve semicolons ;;;;;;;;;;;; to be eaten at a rate not exceeding one per commit."
  [knighthood]="The moth is to kneel, be tapped upon each wing with a cotton bud, and rise as Sir. Dusting of the shoulders is customary."
  [lamp]="The petitioner may bonk the porch lamp three times after curfew. A fourth bonk is treason."
  [trifle]="A second helping is granted. The Royal Spoon is lent for the occasion and must be returned unlicked."
)
declare -A PET_DENIED=(
  [goose]="The Crown finds that Baron Gerald was, on balance, honking in an official capacity."
  [soup]="The soup ban stands. Mayor Mittens was consulted and sat on the petition."
  [semicolons]="The Crown notes that Bloop has already eaten the semicolon from the petition itself."
  [knighthood]="There are already more moths knighted than there are lampshades to be knight of."
  [lamp]="The porch lamp has asked, through counsel, to be left alone after dark."
  [trifle]="The Royal Trifle is finished. There is a spoon-shaped hole where the second helping was."
)
GROUNDS=(
  "He honked at me on a Tuesday"
  "Precedent (there is none)"
  "Soup is, broadly, a human right"
  "Bloop said please (without the semicolon)"
  "I have a note from my mother"
  "The moth looked very sincere"
  "Article VII of the Goose Accords"
  "It seemed like a good idea at the time"
)
SEALS=(
  "the Wax Seal of the Lesser Crown"
  "a thumbprint in trifle custard"
  "Gerald's footprint, obtained without consent"
  "a moth-wing impression, slightly dusty"
  "a potato stamp"
  "no seal at all, which is bold"
)
CLERKS=("three clerks and a moth" "seven clerks, one of them asleep" "a committee of moths" "the Under-Clerk of Small Things"
        "two clerks and a borrowed owl" "the entire night shift, minus Bloop")
MONTHS=("Mothember" "Honkuary" "Custardine" "Lampril" "Semicolune" "Soupless" "Gooseleaf" "Trifleby")
REFERRALS=("The Ministry of Goose Affairs will consider the matter at its next meeting, which Gerald chairs."
           "The Ministry of Goose Affairs has stamped the petition RECEIVED and then, separately, HONK."
           "The matter is referred to the Ministry of Goose Affairs, where it joins a queue behind a breadcrumb.")

# --------------------------------------------------------------------------------------------
# The Office's dice: a little linear congruential generator, so a seed always means one decree
# --------------------------------------------------------------------------------------------
RNG=1 R=0
seed_rng() { local c; c=$(printf '%s' "$1" | cksum); RNG=$(( ${c%% *} % 2147483648 )); }
roll() { RNG=$(( (RNG * 1103515245 + 12345) % 2147483648 )); R=$(( (RNG >> 8) % $1 )); }

# --------------------------------------------------------------------------------------------
# The Decree
#   decide sets OUTCOME (GRANTED | DENIED | REFERRED) from the petition and the dice
#   compose prints the framed decree
# Inputs (globals): PET, GROUND_IDX (array of indices), NAME, SEAL_IDX, SWORN (yes|no), SEED_LABEL
# --------------------------------------------------------------------------------------------
decide() {
  roll 100
  if [[ $SWORN != yes ]]; then OUTCOME=DENIED; return; fi
  local gooseish=0
  [[ $PET == goose ]] && gooseish=1
  [[ $SEAL_IDX == 2 ]] && gooseish=1
  for g in "${GROUND_IDX[@]}"; do [[ $g == 0 || $g == 6 ]] && gooseish=1; done
  local refer=10 grant=$(( 35 + 8 * ${#GROUND_IDX[@]} ))
  (( gooseish )) && refer=45
  [[ $SEAL_IDX == 0 ]] && grant=$(( grant + 10 ))
  if   (( R < refer )); then OUTCOME=REFERRED
  elif (( R < refer + grant )); then OUTCOME=GRANTED
  else OUTCOME=DENIED; fi
}

if [[ -t 1 && -z ${NO_COLOR:-} ]]; then
  GOLD=$'\e[33m' BOLD=$'\e[1m' OFF=$'\e[0m'
else
  GOLD='' BOLD='' OFF=''
fi

line()   { printf '%s║%s %s%*s %s║%s\n' "$GOLD" "$OFF" "$1" "$(( W - ${#1} ))" '' "$GOLD" "$OFF"; }   # pads by characters, not bytes
centre() { local s=$1 l=$(( (W - ${#1}) / 2 )); printf -v s '%*s%s' "$l" '' "$s"; line "$s"; }
bold_centre() { # centred, bold, but padded by its plain width
  local l=$(( (W - ${#1}) / 2 )) r=$(( W - ${#1} - (W - ${#1}) / 2 ))
  printf '%s║%s %*s%s%s%s%*s %s║%s\n' "$GOLD" "$OFF" "$l" '' "$BOLD" "$1" "$OFF" "$r" '' "$GOLD" "$OFF"
}
para()   { # word-wraps by characters (fold counts bytes, and names may have accents)
  local cur="" word words; read -ra words <<<"$1"
  for word in "${words[@]}"; do
    if [[ -z $cur ]]; then cur=$word
    elif (( ${#cur} + 1 + ${#word} <= W )); then cur+=" $word"
    else line "$cur"; cur=$word; fi
  done
  [[ -n $cur ]] && line "$cur"
}
rule()   { local s; printf -v s '%*s' "$(( W + 2 ))" ''; printf '%s%s%s%s%s\n' "$GOLD" "$1" "${s// /═}" "$2" "$OFF"; }

compose() {
  roll 9000; local number=$(( R + 1000 ))
  roll 28;   local day=$(( R + 1 ))
  roll ${#MONTHS[@]}; local month=${MONTHS[R]}
  roll ${#CLERKS[@]}; local clerks=${CLERKS[R]}
  roll 90;   local minutes=$(( R + 3 ))
  roll ${#REFERRALS[@]}; local referral=${REFERRALS[R]}
  local suffix=th
  case $day in 1|21) suffix=st ;; 2|22) suffix=nd ;; 3|23) suffix=rd ;; esac

  local grounds="" g
  for g in "${GROUND_IDX[@]}"; do grounds+="${grounds:+; }${GROUNDS[g]}"; done
  [[ -z $grounds ]] && grounds="none whatsoever, which the Crown found refreshing"
  local oath="did swear upon the Royal Trifle"
  [[ $SWORN != yes ]] && oath="declined to swear upon the Royal Trifle, which wounded it"

  local verdict body
  case $OUTCOME in
    GRANTED)  verdict="~~~  PETITION GRANTED  ~~~";  body=${PET_GRANTED[$PET]} ;;
    DENIED)   verdict="~~~  PETITION DENIED  ~~~";   body=${PET_DENIED[$PET]}
              [[ $SWORN != yes ]] && body="No petition may be heard from one who will not swear upon the trifle. The trifle has been consoled." ;;
    REFERRED) verdict="~~~  REFERRED TO THE MINISTRY OF GOOSE AFFAIRS  ~~~"; body=$referral ;;
  esac

  rule ╔ ╗
  line ""
  centre "BY ORDER OF THE CROWN"
  centre "ROYAL DECREE No. $number / CXLV"
  line ""
  para "WHEREAS $NAME did humbly petition the Crown for ${PET_PHRASE[$PET]};"
  line ""
  para "AND WHEREAS the petitioner cited as grounds: $grounds;"
  line ""
  para "AND WHEREAS the petition bore ${SEALS[SEAL_IDX]}, and the petitioner $oath;"
  line ""
  para "NOW THEREFORE, after $minutes minutes of deliberation by $clerks, it is decreed:"
  line ""
  if (( ${#verdict} > W )); then para "$verdict"; else bold_centre "$verdict"; fi
  line ""
  para "$body"
  line ""
  para "Given under the Lesser Crown this $day$suffix day of $month."
  line ""
  line "        Sir Bartholomew Wigglesworth III"
  line "        Clerk of Petitions (full name, please)"
  line ""
  centre "(seed: $SEED_LABEL)"
  rule ╚ ╝
}

# A whole decree from a seed alone, as the Basement likes it
seed_petition() {
  SEED_LABEL=$1; seed_rng "$1"
  roll ${#PET_KEYS[@]}; PET=${PET_KEYS[R]}
  GROUND_IDX=(); local i
  for i in "${!GROUNDS[@]}"; do roll 4; (( R == 0 )) && GROUND_IDX+=("$i"); done
  roll ${#SEALS[@]}; SEAL_IDX=$R
  roll 10; SWORN=yes; (( R == 0 )) && SWORN=no
  local first=(Agatha Barnaby Clementine Dorian Eustace Philippa Mildred Ptolemy Wilhelmina Horace)
  local place=("of the Upper Corridor" "of the Gift Shop" "of No Fixed Lampshade" "of the Porch" "the Younger" "of the Car Park")
  roll ${#first[@]}; NAME=${first[R]}; roll ${#place[@]}; NAME+=" ${place[R]}"
  decide
}

# --------------------------------------------------------------------------------------------
# Saving, leaving, and the Ctrl-C door
# --------------------------------------------------------------------------------------------
SAVE=0
file_decree() { # the decree text on stdin
  local dir="$HERE/decrees" f
  mkdir -p -- "$dir" || return
  f="$dir/decree-$(date +%Y%m%d-%H%M%S)-$$.txt"
  sed 's/\x1b\[[0-9;]*m//g' >"$f" && echo "The decree has been filed: $f"
}

IN_DIALOGS=0
tidy_terminal() {
  if (( IN_DIALOGS )) && [[ -t 1 ]]; then
    stty sane 2>/dev/null; tput rmcup 2>/dev/null; tput cnorm 2>/dev/null; tput sgr0 2>/dev/null; clear 2>/dev/null
  fi
}
withdraw() {
  tidy_terminal
  [[ ${1:-0} != 0 ]] && echo
  echo "The petitioner withdraws. The Office bows, and blows out its candle."
  exit "${1:-0}"
}
trap 'withdraw 130' INT
trap 'withdraw 143' TERM

# --------------------------------------------------------------------------------------------
# The ceremony: whiptail when present, plain questions when not
# --------------------------------------------------------------------------------------------
TITLE="The Royal Petitions Office"
BT="Gallery CXLV · The Sandbox Museum of Questionable Software"
wt() { whiptail --backtitle "$BT" --title "$TITLE" "$@" 3>&1 1>&2 2>&3; }

ask_whiptail() {
  local out args i
  wt --msgbox "Hear ye. The Royal Petitions Office is open.\n\nSir Bartholomew Wigglesworth III, Clerk of Petitions (full name, please), will take your petition to the Crown.\n\nEsc or Cancel at any point and you may withdraw with dignity." 14 64 || withdraw

  args=(); for i in "${!PET_KEYS[@]}"; do args+=("$((i + 1))" "${PET_MENU[${PET_KEYS[i]}]}"); done
  out=$(wt --menu "What does the petitioner seek of the Crown?" 16 70 6 "${args[@]}") || withdraw
  PET=${PET_KEYS[out - 1]}

  args=(); for i in "${!GROUNDS[@]}"; do args+=("$((i + 1))" "${GROUNDS[i]}" OFF); done
  out=$(wt --separate-output --checklist "Upon what grounds? (Space to tick, Enter to proceed)" 18 70 8 "${args[@]}") || withdraw
  GROUND_IDX=(); for i in $out; do GROUND_IDX+=("$((i - 1))"); done

  while :; do
    out=$(wt --inputbox "The petitioner's name, for the parchment:" 10 64 "") || withdraw
    NAME=$(clean_name "$out"); [[ -n $NAME ]] && break
    wt --msgbox "The Crown cannot grant things to nobody. It has tried." 8 60 || withdraw
  done

  args=(); for i in "${!SEALS[@]}"; do args+=("$((i + 1))" "${SEALS[i]^}" "$([[ $i == 0 ]] && echo ON || echo OFF)"); done
  out=$(wt --radiolist "Affix a seal:" 16 70 6 "${args[@]}") || withdraw
  SEAL_IDX=$(( out - 1 ))

  wt --yesno "Do you swear, upon the Royal Trifle, that this petition is true, or at least not very false?" 10 64 \
     --yes-button "I swear" --no-button "I do not"
  case $? in 0) SWORN=yes ;; 1) SWORN=no ;; *) withdraw ;; esac

  local msgs=("The clerks unroll the petition..." "A clerk reads it aloud, slowly." "Gerald honks from the gallery; he is removed."
              "The trifle is consulted." "A moth lands on the seal. Deliberations pause." "The Crown clears its throat.")
  {
    for i in $(seq 0 4 100); do
      printf 'XXX\n%d\n%s\nXXX\n' "$i" "${msgs[i * ${#msgs[@]} / 101]}"
      sleep 0.08
    done
  } | whiptail --backtitle "$BT" --title "The clerks deliberate" --gauge "" 8 64 0
}

ask_plain() {
  local out i
  say() { printf '%s\n' "$@"; }
  get() { printf '%s ' "$1"; IFS= read -r out || { echo; withdraw; }; [[ $out == q || $out == Q ]] && withdraw; }
  say "" "  THE ROYAL PETITIONS OFFICE  (Gallery CXLV)" \
      "  Sir Bartholomew Wigglesworth III, Clerk of Petitions, takes your petition." \
      "  (type q, or Ctrl-D, at any question to withdraw with dignity)" ""
  for i in "${!PET_KEYS[@]}"; do say "  $((i + 1)). ${PET_MENU[${PET_KEYS[i]}]}"; done
  while :; do get "What does the petitioner seek? [1-${#PET_KEYS[@]}]"; [[ $out =~ ^[1-6]$ ]] && break; done
  PET=${PET_KEYS[out - 1]}
  say ""; for i in "${!GROUNDS[@]}"; do say "  $((i + 1)). ${GROUNDS[i]}"; done
  get "Upon what grounds? (numbers, separated by spaces; blank for none)"
  GROUND_IDX=(); for i in $out; do [[ $i =~ ^[1-8]$ && " ${GROUND_IDX[*]} " != *" $((i - 1)) "* ]] && GROUND_IDX+=("$((i - 1))"); done
  while :; do say ""; get "The petitioner's name, for the parchment:"; NAME=$(clean_name "$out"); [[ -n $NAME ]] && break; done
  say ""; for i in "${!SEALS[@]}"; do say "  $((i + 1)). ${SEALS[i]^}"; done
  while :; do get "Affix a seal: [1-${#SEALS[@]}]"; [[ $out =~ ^[1-6]$ ]] && break; done
  SEAL_IDX=$(( out - 1 ))
  say ""
  while :; do get "Do you swear upon the Royal Trifle? [y/n]"; case $out in [yY]*) SWORN=yes; break ;; [nN]*) SWORN=no; break ;; esac; done
  say "" "  The clerks deliberate..." ""
}

clean_name() { # printable, trimmed, not too long for a parchment
  local s; s=$(printf '%s' "$1" | tr -d '\000-\037\177' | sed 's/^[[:space:]]*//; s/[[:space:]]*$//')
  printf '%s' "${s:0:40}"
}

ceremony() {
  if [[ -z ${PETITIONS_NO_WHIPTAIL:-} ]] && command -v whiptail >/dev/null && [[ -t 0 && -t 1 ]]; then
    IN_DIALOGS=1; ask_whiptail; tidy_terminal; IN_DIALOGS=0
  else
    ask_plain
  fi
  local g; g=$(printf '%s|%s|%s|%s|%s' "$PET" "${GROUND_IDX[*]}" "$NAME" "$SEAL_IDX" "$SWORN")
  SEED_LABEL=$(printf '%s' "$g" | cksum | cut -d' ' -f1); seed_rng "$g"
  decide
}

usage() { sed -n '4,11p' "${BASH_SOURCE[0]}" | sed 's/^# \{0,1\}//'; }

# --------------------------------------------------------------------------------------------
MODE=ceremony SEED=""
while (( $# )); do
  case $1 in
    --decree)  [[ $# -ge 2 ]] || { echo "--decree needs a SEED (any word will do)" >&2; exit 2; }
               MODE=decree SEED=$2; shift ;;
    --decree=*) MODE=decree SEED=${1#*=} ;;
    --sample)  MODE=decree SEED=$(( (RANDOM << 15 | RANDOM) % 100000 )) ;;
    --save)    SAVE=1 ;;
    -h|--help) usage; exit 0 ;;
    *) echo "The Office does not recognise '$1'. Try --help." >&2; exit 2 ;;
  esac
  shift
done

if [[ $MODE == decree ]]; then seed_petition "$SEED"; else ceremony; fi
DECREE=$(compose)
printf '%s\n' "$DECREE"
(( SAVE )) && file_decree <<<"$DECREE"
exit 0
