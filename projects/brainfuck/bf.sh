#!/usr/bin/env bash
# bf.sh -- a Brainfuck interpreter in pure bash.
# No awk, no sed, no python: just bash arithmetic, arrays and stubbornness.
#
# Usage:  ./bf.sh program.bf  < input
#         ./bf.sh -e '++++++++[>++++++++<-]>+.'   (program inline)
#
# Semantics:
#   * 30,000-cell tape, 8-bit cells that wrap (255 + 1 = 0, 0 - 1 = 255)
#   * pointer leaving the tape is an error (exit 3)
#   * ',' reads one byte from stdin; at EOF the cell is SET TO 0
#   * unmatched '[' or ']' is reported before running (exit 2)
#   * runs of + - < > are folded into one step, because bash needs all the help it can get
#   * if a program runs longer than a few seconds, a note goes to stderr
set -u
export LC_ALL=C

die() { printf 'bf.sh: %s\n' "$1" >&2; exit "${2:-1}"; }

if [[ ${1-} == -e ]]; then
    [[ $# -ge 2 ]] || die "usage: bf.sh -e 'code'"
    src=$2
elif [[ $# -eq 1 ]]; then
    [[ -r $1 ]] || die "cannot read '$1'"
    src=$(<"$1")
else
    die "usage: bf.sh program.bf  (or: bf.sh -e 'code')"
fi

# ---- compile: keep only the eight commands, fold runs, match brackets ----
ops=() args=() lines=() stack=() jump=()
line=1 col=0 n=0
for (( i = 0; i < ${#src}; i++ )); do
    c=${src:i:1}
    case $c in
        $'\n') (( line++ )); continue ;;
        '+'|'-'|'<'|'>')
            if (( n > 0 )) && [[ ${ops[n-1]} == "$c" ]]; then
                (( args[n-1]++ ))
            else
                ops[n]=$c args[n]=1 lines[n]=$line; (( n++ ))
            fi ;;
        '.'|',')
            ops[n]=$c args[n]=1 lines[n]=$line; (( n++ )) ;;
        '[')
            ops[n]=$c lines[n]=$line; stack+=("$n"); (( n++ )) ;;
        ']')
            (( ${#stack[@]} )) || die "unmatched ']' on line $line" 2
            open=${stack[-1]}; unset 'stack[-1]'
            ops[n]=$c lines[n]=$line
            jump[open]=$n jump[n]=$open; (( n++ )) ;;
    esac
done
if (( ${#stack[@]} )); then
    die "unmatched '[' on line ${lines[${stack[-1]}]} (it opens a loop that never closes)" 2
fi

# ---- read all of stdin up front (only if the program wants it) ----
input='' inpos=0
if [[ $src == *,* ]] && [[ ! -t 0 ]]; then
    IFS= read -r -d '' input || true
fi

# ---- run ----
declare -a tape
ptr=0 pc=0 steps=0 warned=0
SECONDS=0
while (( pc < n )); do
    case ${ops[pc]} in
        '+') (( tape[ptr] = (${tape[ptr]:-0} + args[pc]) & 255 )) ;;
        '-') (( tape[ptr] = (${tape[ptr]:-0} - args[pc]) & 255 )) ;;
        '>') (( ptr += args[pc] )); (( ptr < 30000 )) || die "pointer fell off the right end of the tape" 3 ;;
        '<') (( ptr -= args[pc] )); (( ptr >= 0 ))    || die "pointer fell off the left end of the tape" 3 ;;
        '.') printf -v oct '%03o' "${tape[ptr]:-0}"; printf "\\$oct" ;;
        ',') if (( inpos < ${#input} )); then
                 printf -v tape[ptr] '%d' "'${input:inpos:1}"
                 (( tape[ptr] &= 255, inpos++ ))
             else
                 tape[ptr]=0          # EOF: cell becomes 0
             fi ;;
        '[') (( ${tape[ptr]:-0} )) || pc=${jump[pc]} ;;
        ']') (( ${tape[ptr]:-0} )) && pc=${jump[pc]} ;;
    esac
    (( pc++ ))
    if (( ++steps % 50000 == 0 && !warned && SECONDS >= 3 )); then
        printf '\n[bf.sh] the interpreter is thinking very hard (%d steps so far, bash is doing its best)\n' "$steps" >&2
        warned=1
    fi
done
exit 0
