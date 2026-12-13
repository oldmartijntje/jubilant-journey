#!/usr/bin/env bash
# test.sh -- Dusty walks the Garden Line with a clipboard, then calls in at
# Glissando & Pace (Gallery CCXX, built on a copy of the Gallery CLVII tram).
#  1. the tram's own tcltest suite (tests.tcl), which must report 0 failures;
#  2. the board printed by tclsh must match expected-board.txt exactly,
#     with nothing at all on stderr;
#  3. the agency's tcltest suite (estate-tests.tcl), 0 failures;
#  4. the window card and the chain must match expected-estate.txt exactly,
#     again with nothing on stderr.
# Without tclsh this says so and stops; in CI (where $CI is set) a missing
# tclsh is a failure.
set -euo pipefail
cd "$(dirname "$0")"

if ! command -v tclsh >/dev/null 2>&1; then
    if [ -n "${CI:-}" ]; then
        echo "FAIL: tclsh not found, and the cloud promised a Tcl" >&2
        exit 1
    fi
    echo "SKIPPED: no tclsh on this machine; the cloud runs the Garden Line tests"
    exit 0
fi

echo 'puts "Tcl [info patchlevel]"' | tclsh

echo "== check 1: tcltest"
status=0
tclsh tests.tcl > tests.log 2>&1 || status=$?
cat tests.log
if [ "$status" -ne 0 ] || ! grep -Eq 'Failed[[:space:]]+0' tests.log; then
    echo "FAIL: the Garden Line's tests did not all pass" >&2
    exit 1
fi

echo "== check 2: the timetable board"
tclsh timetable.tcl > actual-board.txt 2> warnings.txt
if [ -s warnings.txt ]; then
    cat warnings.txt >&2
    echo "FAIL: tclsh had something to say on stderr" >&2
    exit 1
fi
if diff -u expected-board.txt actual-board.txt; then
    echo "PASS: the board is exactly as Dusty wrote it out by hand."
else
    echo "FAIL: the board differs from expected-board.txt" >&2
    exit 1
fi

echo "== check 3: the agency's tcltest"
status=0
tclsh estate-tests.tcl > estate-tests.log 2>&1 || status=$?
cat estate-tests.log
if [ "$status" -ne 0 ] || ! grep -Eq 'Failed[[:space:]]+0' estate-tests.log; then
    echo "FAIL: Glissando & Pace did not pass their inspection" >&2
    exit 1
fi

echo "== check 4: the window card and the chain"
tclsh estate.tcl > actual-estate.txt 2> warnings.txt
if [ -s warnings.txt ]; then
    cat warnings.txt >&2
    echo "FAIL: tclsh had something to say on stderr" >&2
    exit 1
fi
if diff -u expected-estate.txt actual-estate.txt; then
    echo "PASS: the window card and the chain are exactly as Dusty read them through."
else
    echo "FAIL: the agency differs from expected-estate.txt" >&2
    exit 1
fi
