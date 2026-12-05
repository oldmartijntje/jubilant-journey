#!/usr/bin/env bash
# proclaim.sh -- the Royal Assembly Line: three sed scripts in a row.
#   ./proclaim.sh notice.txt          # proclaim a file
#   echo "I want tea" | ./proclaim.sh # or proclaim stdin
#   ./proclaim.sh --stage decree x.txt  # run one stage only (decree|numerals|ceremony)
set -euo pipefail
HERE="$(cd "$(dirname "$0")" && pwd)"
if [ "${1:-}" = "--stage" ]; then
    stage="${2:?which stage? decree, numerals or ceremony}"; shift 2
    exec sed -Ef "$HERE/$stage.sed" "$@"
fi
cat -- "${@:--}" \
  | sed -Ef "$HERE/decree.sed" \
  | sed -Ef "$HERE/numerals.sed" \
  | sed -Ef "$HERE/ceremony.sed"
