#!/usr/bin/env bash
# The Gravel Cup. Builds into work/ (git-ignored, Go's build cache too) and runs. Go standard library only.
#   bash projects/pebble-bowls/run.sh                  # from the recorded fixture, offline
#   bash projects/pebble-bowls/run.sh --live           # ask the GitHub API first (GET only, via gh)
#   bash projects/pebble-bowls/run.sh --live --record  # and save the trimmed answer as the new fixture
#   bash projects/pebble-bowls/run.sh test
set -euo pipefail
here="$(cd "$(dirname "$0")" && pwd)"
export GOCACHE="$here/work/gocache" GOPATH="$here/work/gopath" GOTOOLCHAIN=local GOFLAGS=-mod=mod
cd "$here"
if [[ "${1:-}" == "test" ]]; then exec go test -count=1 -v .; fi
go build -o work/pebbles .
exec ./work/pebbles "$@"
