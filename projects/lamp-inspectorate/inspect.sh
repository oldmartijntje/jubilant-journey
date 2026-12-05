#!/usr/bin/env bash
# The Lamp Inspectorate's front desk. All the thinking happens in jq; this just holds the door.
#   ./inspect.sh                     the full Annual Report
#   ./inspect.sh league|awards       one section
#   ./inspect.sh bonks [height] [ink]
#   ./inspect.sh remarks [inspector]
#   ./inspect.sh lamp <id>
#   LOG=other.json ./inspect.sh      inspect a different year
set -euo pipefail
HERE="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
LOG="${LOG:-$HERE/inspections.json}"
run() { local prog="$1"; shift; jq -r -L "$HERE/jq" -f "$HERE/jq/$prog.jq" "$@" "$LOG"; }

case "${1:-report}" in
  report)  run report ;;
  league)  run league ;;
  awards)  run awards ;;
  bonks)   run bonks --argjson height "${2:-10}" --arg ink "${3:-#}" ;;
  remarks) run remarks --arg inspector "${2:-}" ;;
  lamp)    [ $# -ge 2 ] || { echo "Which lamp? Try: $(jq -r '[.lamps[].id] | join(", ")' "$LOG")" >&2; exit 2; }
           run lamp --arg lamp "$2" ;;
  -h|--help|help) sed -n '2,8p' "$0" | sed 's/^# \{0,1\}//' ;;
  *) echo "The Inspectorate has no department called '$1'. Try --help." >&2; exit 2 ;;
esac
