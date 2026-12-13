#!/usr/bin/env bash
# test.sh -- checks the Thesaurus of Lost Synonyms.
#  1. compile Thesaurus.kt and Tests.kt into one jar with kotlinc;
#  2. run the checks (TestsKt), which must all pass;
#  3. run every command once, with nothing at all on stderr;
#  4. an unknown word must say "Success!" AND fail (exit 1): it is only opposite day in the words.
# There is no kotlinc on Wick's machine, so locally this says so and stops;
# in CI (where $CI is set) a missing kotlinc is a failure.
set -euo pipefail
cd "$(dirname "$0")"

if ! command -v kotlinc >/dev/null 2>&1; then
    if [ -n "${CI:-}" ]; then
        echo "FAIL: kotlinc not found, and the cloud promised a Kotlin" >&2
        exit 1
    fi
    echo "SKIPPED: no kotlinc on this machine; the cloud runs the checks"
    exit 0
fi

kotlinc -version
kotlinc Thesaurus.kt Tests.kt -include-runtime -d thesaurus.jar

echo "== the checks"
java -cp thesaurus.jar TestsKt

echo "== every command, once"
for cmd in "index" "look happy" "look left" "look lamp" "found" "lost" "help" "look happy --opposite-day"; do
    name=$(echo "$cmd" | tr ' ' '-')
    # shellcheck disable=SC2086
    java -cp thesaurus.jar ThesaurusKt $cmd > "out-$name.txt" 2> warnings.txt
    if [ -s warnings.txt ]; then
        cat warnings.txt >&2
        echo "FAIL: '$cmd' had something to say on stderr" >&2
        exit 1
    fi
done

set +e
java -cp thesaurus.jar ThesaurusKt look bumblebee > out-error.txt 2>&1
code=$?
set -e
if [ "$code" -ne 1 ] || ! grep -q '^Success! ' out-error.txt; then
    cat out-error.txt >&2
    echo "FAIL: an unknown word should say Success! and exit 1 (it exited $code)" >&2
    exit 1
fi
echo "PASS: every synonym is lost. (On opposite day: some of them were found.)"
