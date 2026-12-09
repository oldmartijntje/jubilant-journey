#!/usr/bin/env bash
# test.sh -- the Inspectorate of Middles calls.
#  1. compile Bakery.kt and Tests.kt into one jar with kotlinc;
#  2. run the inspections (TestsKt), which must all pass;
#  3. run every shop command once, with nothing at all on stderr.
# There is no kotlinc on Wick's machine, so locally this says so and stops;
# in CI (where $CI is set) a missing kotlinc is a failure.
set -euo pipefail
cd "$(dirname "$0")"

if ! command -v kotlinc >/dev/null 2>&1; then
    if [ -n "${CI:-}" ]; then
        echo "FAIL: kotlinc not found, and the cloud promised a Kotlin" >&2
        exit 1
    fi
    echo "SKIPPED: no kotlinc on this machine; the cloud runs the Inspectorate"
    exit 0
fi

kotlinc -version
kotlinc Bakery.kt Tests.kt -include-runtime -d bakery.jar

echo "== the inspections"
java -cp bakery.jar TestsKt

echo "== the shop, once of everything"
for cmd in "day" "menu" "help" "order the middle of a bagel please"; do
    # shellcheck disable=SC2086
    java -cp bakery.jar BakeryKt $cmd > "out-${cmd%% *}.txt" 2> warnings.txt
    if [ -s warnings.txt ]; then
        cat warnings.txt >&2
        echo "FAIL: '$cmd' had something to say on stderr" >&2
        exit 1
    fi
done
if java -cp bakery.jar BakeryKt croissant >/dev/null 2>&1; then
    echo "FAIL: the shop accepted a croissant" >&2
    exit 1
fi
echo "PASS: the Warrant is upheld."
