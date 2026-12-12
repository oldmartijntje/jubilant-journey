#!/usr/bin/env bash
# test.sh -- the trifle's annual check-up, which also has to be quick.
#   bash projects/sentient-trifle/test.sh               (--regenerate rewrites the samples)
#  1. build (offline, stdlib only: no NuGet packages, nothing restored from anywhere)
#  2. sentient-trifle --self-test (the trifle checks itself, in C#)
#  3. the printed samples in samples/ must match, word for word
#  4. THE TWIST: every run of the program, start to exit, must take under one second
#     (wall clock, measured from outside, the .NET start-up included). Even --live,
#     which really waits for each thought, must be done before the second is up.
set -uo pipefail
cd "$(dirname "$0")"
export DOTNET_CLI_TELEMETRY_OPTOUT=1 DOTNET_NOLOGO=1
dotnet build -nologo -v q >/dev/null || { echo "FAIL: the trifle would not set (build failed)"; exit 1; }
trifle=./bin/Debug/net10.0/sentient-trifle
fail=0
"$trifle" --help >/dev/null 2>&1 || true   # one cold start to wake the disk cache; not timed

"$trifle" --self-test || fail=1

declare -A recipe=(
  [a-whole-life]=""
  [the-terms]="--terms"
  [the-jelly]="--layer jelly"
)
for name in "${!recipe[@]}"; do
  out=$("$trifle" ${recipe[$name]} </dev/null)
  if [ "${1:-}" == "--regenerate" ]; then printf '%s\n' "$out" > "samples/$name.txt"; echo "printed samples/$name.txt"; continue; fi
  if diff -u "samples/$name.txt" <(printf '%s\n' "$out") >/dev/null; then echo "ok   sample $name"
  else echo "FAIL sample $name"; diff -u "samples/$name.txt" <(printf '%s\n' "$out") | head -20; fail=1; fi
done

# The stopwatch. Milliseconds from the outside, process start to process exit.
slowest=0
time_it() {  # time_it LABEL ARGS...
  local label=$1; shift
  local t0 t1 ms code
  t0=$(date +%s%N)
  "$trifle" "$@" >/dev/null </dev/null; code=$?
  t1=$(date +%s%N)
  ms=$(( (t1 - t0) / 1000000 ))
  (( ms > slowest )) && slowest=$ms
  if (( code == 0 && ms < 1000 )); then echo "ok   under a second: $label (${ms} ms)"
  else echo "FAIL under a second: $label took ${ms} ms (exit $code)"; fail=1; fi
}
for i in 1 2 3 4 5; do time_it "a whole life, run $i"; done
time_it "the terms" --terms
time_it "one layer" --layer sponge
time_it "the self-test" --self-test
time_it "the live life (it really waits for every thought)" --live
echo "     slowest run: ${slowest} ms of the 1000 the trifle is allowed"

[ $fail -eq 0 ] && echo "PASS: the trifle is sentient, at peace, and quick about it." || { echo "FAIL: the trifle has overset."; exit 1; }
