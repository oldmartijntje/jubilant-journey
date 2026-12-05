#!/usr/bin/env bash
# read.sh  show the terminal edition of the Charter (built if missing).
set -euo pipefail
cd "$(dirname "$0")"
[ -f charter.txt ] || ./build.sh >/dev/null
if [ -t 1 ]; then less -R charter.txt; else cat charter.txt; fi
