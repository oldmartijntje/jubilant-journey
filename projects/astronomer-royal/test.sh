#!/usr/bin/env bash
# test.sh -- the Astronomer Royal checks his sums.
#  1. reference.py (Python) must reproduce expected-almanack.txt exactly.
#  2. invariants.py reads the printed page back and checks that the sky
#     makes sense (31 nights, sunrise before sunset, the moon waxes, the
#     lamp verdict follows from light and cloud, and so on).
#  3. almanack.f90 must compile with gfortran -std=f2018 -Wall -Wextra,
#     run, print the very same page, and pass the same invariants.
# Without gfortran, step 3 is skipped locally, but never in CI.
set -euo pipefail
cd "$(dirname "$0")"

echo "== check 1: the Python understudy"
python3 reference.py --check

echo "== check 2: the invariants of the heavens (expected-almanack.txt)"
python3 invariants.py expected-almanack.txt

if ! command -v gfortran >/dev/null 2>&1; then
    if [ -n "${CI:-}" ]; then
        echo "FAIL: gfortran not found, and the cloud promised a compiler" >&2
        exit 1
    fi
    echo "== check 3: SKIPPED (no gfortran on this machine; the cloud compiles it)"
    exit 0
fi

echo "== check 3: the Fortran original"
gfortran --version | head -1
gfortran -std=f2018 -Wall -Wextra -pedantic -O2 -o almanack almanack.f90
./almanack | sed 's/[[:space:]]*$//' > actual-almanack.txt
python3 invariants.py actual-almanack.txt
if diff -u expected-almanack.txt actual-almanack.txt; then
    echo "PASS: Fortran and Python agree, to the minute."
else
    echo "FAIL: the Fortran almanack differs from expected-almanack.txt" >&2
    exit 1
fi
