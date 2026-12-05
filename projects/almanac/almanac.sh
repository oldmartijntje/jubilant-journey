#!/bin/sh
# The Museum Almanac: git history in, almanac out.
# usage: sh projects/almanac/almanac.sh [--plain] [--width N]
here=$(dirname "$0")
plain=0; width=60
[ -t 1 ] || plain=1
while [ $# -gt 0 ]; do
  case "$1" in
    --plain) plain=1 ;;
    --width) width=$2; shift ;;
    *) echo "The almanac doesn't know '$1'. Try --plain or --width N." >&2; exit 1 ;;
  esac
  shift
done
git -C "$here" log --reverse --pretty=format:'%ad|%s' --date=format:'%Y-%m-%d %H' |
  awk -v plain="$plain" -v width="$width" -f "$here/almanac.awk"
