#!/usr/bin/env bash
# test.sh -- audit the Royal Exchequer.
#  1. reference.py (Python) must reproduce expected-report.txt exactly.
#  2. EXCHEQUER.cbl (GnuCOBOL, fixed format) must compile with -Wall,
#     run, and print the very same statement (trailing spaces stripped).
# Without cobc, step 2 is skipped locally, but never in CI.
set -euo pipefail
cd "$(dirname "$0")"

echo "== audit 1: the Python understudy"
python3 reference.py --check

if ! command -v cobc >/dev/null 2>&1; then
    if [ -n "${CI:-}" ]; then
        echo "FAIL: cobc not found, and the cloud promised a compiler" >&2
        exit 1
    fi
    echo "== audit 2: SKIPPED (no cobc on this machine; the cloud compiles it)"
    exit 0
fi

echo "== audit 2: the COBOL original"
cobc --version | head -1
cobc -x -Wall -fixed -o exchequer EXCHEQUER.cbl
./exchequer | sed 's/[[:space:]]*$//' > actual-report.txt
if diff -u expected-report.txt actual-report.txt; then
    echo "PASS: COBOL and Python agree, to the semicolon."
else
    echo "FAIL: the COBOL statement differs from expected-report.txt" >&2
    exit 1
fi
