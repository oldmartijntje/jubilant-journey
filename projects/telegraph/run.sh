#!/usr/bin/env bash
# The Wigglesworth Telegraph Office. Compiles (into build/, git-ignored) and runs. Java 8 or newer.
#   bash projects/telegraph/run.sh send --to "Baron Gerald" "ARRIVE PORCH 2340 STOP"
#   bash projects/telegraph/run.sh send --to NAME --wav out.wav TEXT   (or --ogg out.ogg, via ffmpeg)
#   bash projects/telegraph/run.sh decode ".-- .. -.-. -.-"
#   bash projects/telegraph/run.sh ledger [--all | --date 2026-12-05]
#   bash projects/telegraph/run.sh schedule
#   bash projects/telegraph/run.sh test
# The ledger lives in projects/telegraph/ledger.tsv (git-ignored). Nothing is ever played aloud.
set -euo pipefail
here="$(cd "$(dirname "$0")" && pwd)"
mkdir -p "$here/build"
javac -encoding UTF-8 -d "$here/build" "$here/Telegraph.java" "$here/TelegraphTest.java"
if [[ "${1:-}" == "test" ]]; then exec java -cp "$here/build" TelegraphTest; fi
exec java -Dfile.encoding=UTF-8 -Dtelegraph.ledger="$here/ledger.tsv" -cp "$here/build" Telegraph "$@"
