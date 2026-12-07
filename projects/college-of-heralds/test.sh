#!/usr/bin/env bash
# test.sh -- the College examines itself.
#  1. reference.py (the Python clerk, reading the facts out of heralds.pl)
#     must reproduce expected-roll.txt, and index.html must hang it.
#  2. SWI-Prolog runs the plunit tests in tests.pl.
#  3. SWI-Prolog runs main; it must print expected-roll.txt exactly, and
#     without a single warning.
# Without swipl, steps 2 and 3 are skipped locally, but never in CI.
set -euo pipefail
cd "$(dirname "$0")"

echo "== check 1: the Python clerk"
python3 reference.py --check

if ! command -v swipl >/dev/null 2>&1; then
    if [ -n "${CI:-}" ]; then
        echo "FAIL: swipl not found, and the cloud promised a Prolog" >&2
        exit 1
    fi
    echo "== checks 2 and 3: SKIPPED (no SWI-Prolog on this machine; the cloud runs it)"
    exit 0
fi

swipl --version

echo "== check 2: plunit"
status=0
swipl -g run_tests -t halt tests.pl > tests.log 2>&1 || status=$?
cat tests.log
if [ "$status" -ne 0 ] || grep -Eq '\b[1-9][0-9]* tests? failed|^ERROR' tests.log; then
    echo "FAIL: the College's tests did not all pass" >&2
    exit 1
fi

echo "== check 3: the Roll of Arms"
swipl -g main -t halt heralds.pl > actual-roll.txt 2> warnings.txt
if [ -s warnings.txt ]; then
    cat warnings.txt >&2
    echo "FAIL: SWI-Prolog had something to say on stderr" >&2
    exit 1
fi
if diff -u expected-roll.txt actual-roll.txt; then
    echo "PASS: SWI-Prolog and the clerk agree on every line of the Roll."
else
    echo "FAIL: the Roll printed by SWI-Prolog differs from expected-roll.txt" >&2
    exit 1
fi
