#!/usr/bin/env bash
# The Night Bus. Compiles (into build/, git-ignored) and runs. Java 8 or newer.
#   bash projects/night-bus/run.sh [--seed N] [--map] [--timetable]
#   bash projects/night-bus/run.sh test
set -euo pipefail
here="$(cd "$(dirname "$0")" && pwd)"
mkdir -p "$here/build"
javac -encoding UTF-8 -d "$here/build" "$here/NightBus.java" "$here/NightBusTest.java"
if [[ "${1:-}" == "test" ]]; then exec java -cp "$here/build" NightBusTest; fi
exec java -Dfile.encoding=UTF-8 -cp "$here/build" NightBus "$@"
