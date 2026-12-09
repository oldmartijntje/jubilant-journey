#!/usr/bin/env bash
# test.sh -- the Board of Ordnance inspects the Royal Survey of the Chesterfield.
#  1. run the inspections (test.bqn), which must all pass;
#  2. print the sheet (atlas.bqn) with nothing at all on stderr;
#  3. compare it, character for character, with the sheet written out by hand.
# There is no bqn on Wick's machine, so locally this says so and stops;
# in CI (where $CI is set) a missing bqn is a failure.
set -euo pipefail
cd "$(dirname "$0")"

if ! command -v bqn >/dev/null 2>&1; then
    if [ -n "${CI:-}" ]; then
        echo "FAIL: bqn not found, and the cloud promised a CBQN" >&2
        exit 1
    fi
    echo "SKIPPED: no bqn on this machine; the cloud surveys the sofa"
    exit 0
fi

echo "== the inspections"
bqn test.bqn

echo "== the sheet"
bqn atlas.bqn > out-atlas.txt 2> warnings.txt
if [ -s warnings.txt ]; then
    echo "FAIL: the survey made a noise on stderr:" >&2
    cat warnings.txt >&2
    exit 1
fi
diff -u expected-atlas.txt out-atlas.txt
echo "The sheet matches the hand-drawn copy. The sofa is surveyed."
