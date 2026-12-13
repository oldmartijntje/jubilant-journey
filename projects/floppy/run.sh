#!/usr/bin/env bash
# The Floppy That Remembers Being The Save Button. Compiles (into work/, git-ignored) and runs. Java 8 or newer.
#   bash projects/floppy/run.sh                     # demo: format, DIR, CHKDSK, TYPE
#   bash projects/floppy/run.sh dir work/museum.img MOTHS
#   bash projects/floppy/run.sh test
set -euo pipefail
here="$(cd "$(dirname "$0")" && pwd)"
mkdir -p "$here/work/classes"
javac -encoding UTF-8 -d "$here/work/classes" "$here/Floppy.java" "$here/FloppyTest.java"
if [[ "${1:-}" == "test" ]]; then
  cd "$here" && exec java -Dfloppy.home="$here" -Dfloppy.work="$here/work" -cp "$here/work/classes" FloppyTest
fi
exec java -Dfile.encoding=UTF-8 -Dfloppy.home="$here" -cp "$here/work/classes" Floppy "$@"
