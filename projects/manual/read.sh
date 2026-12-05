#!/usr/bin/env bash
# read.sh            list the pages
# read.sh bloop      read bloop's page
# read.sh 7 museum   read museum from section 7
set -euo pipefail
source "$(dirname "$0")/lib.sh"

if [ $# -eq 0 ]; then
  echo "The Residents' Manual"
  echo
  while read -r f; do
    printf '  %-40s %s\n' "$(page_name "$f")($(page_sect "$f"))" "$(page_whatis "$f")"
  done < <(pages)
  echo
  echo "Read one with: $0 <name>   (try: $0 kale)"
  exit 0
fi

sect='[0-9]'
if [ $# -ge 2 ]; then sect=$1; shift; fi
name=$1
# Accept "bloop(6)" too.
if [[ $name =~ ^(.+)\(([0-9])\)$ ]]; then name=${BASH_REMATCH[1]}; sect=${BASH_REMATCH[2]}; fi

shopt -s nullglob
matches=("$MANUAL_DIR"/man$sect/"$name".$sect)
if [ ${#matches[@]} -eq 0 ]; then
  echo "No manual entry for $name" >&2
  [ "$name" = bart ] && echo "(and there never will be; see sir-bartholomew-wigglesworth-iii(5))" >&2
  exit 16   # what man(1) uses for "page not found"
fi
page=${matches[0]}

if [ -t 1 ]; then
  MANWIDTH=${MANWIDTH:-$(tput cols 2>/dev/null || echo 80)}
  nroff -man -rLL="${MANWIDTH}n" "$page" | less -R
else
  nroff -man -P-cbou "$page"   # plain text for pipes and files
fi
