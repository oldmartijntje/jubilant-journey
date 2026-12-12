#!/usr/bin/env bash
# test.sh -- the Board of the Bowl audits the Office of the Harbourmaster.
#  1. run the audits (test.bqn), which must all pass;
#  2. print the Notice to Mariners (notice.bqn) with nothing at all on stderr;
#  3. compare it, character for character, with the copy written out by hand.
# There is no bqn on Wick's machine, so locally this says so and stops;
# in CI (where $CI is set) a missing bqn is a failure.
set -euo pipefail
cd "$(dirname "$0")"

if ! command -v bqn >/dev/null 2>&1; then
    if [ -n "${CI:-}" ]; then
        echo "FAIL: bqn not found, and the cloud promised a CBQN" >&2
        exit 1
    fi
    echo "SKIPPED: no bqn on this machine; the cloud files the notice"
    exit 0
fi

echo "== the audits"
bqn test.bqn

echo "== the notice"
bqn notice.bqn > out-notice.txt 2> warnings.txt
if [ -s warnings.txt ]; then
    echo "FAIL: the Office made a noise on stderr:" >&2
    cat warnings.txt >&2
    exit 1
fi
diff -u expected-notice.txt out-notice.txt
echo "The notice matches the hand-written copy. Filed."
