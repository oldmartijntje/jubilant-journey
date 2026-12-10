#!/usr/bin/env bash
# test.sh -- the dress rehearsal for the Coronation of Toastimus I.
#   bash projects/toaster-coronation/test.sh               (--regenerate rewrites the samples)
#  1. build (offline, stdlib only: no NuGet packages, nothing restored from anywhere)
#  2. toaster-coronation --self-test (the Lord Chamberlain's checklist, in C#)
#  3. the printed samples in samples/ must match the service to the last crumb
set -uo pipefail
cd "$(dirname "$0")"
export DOTNET_CLI_TELEMETRY_OPTOUT=1 DOTNET_NOLOGO=1
dotnet build -nologo -v q >/dev/null || { echo "FAIL: the Toaster would not build"; exit 1; }
toaster=./bin/Debug/net10.0/toaster-coronation
fail=0

"$toaster" --self-test || fail=1

declare -A recipe=(
  [order-of-service]=""
  [the-oath]="--part 3"
  [.crumb-tray]="--tidy-up"
)
for name in "${!recipe[@]}"; do
  out=$("$toaster" ${recipe[$name]} </dev/null)
  if [ "${1:-}" == "--regenerate" ]; then printf '%s\n' "$out" > "samples/$name.txt"; echo "printed samples/$name.txt"; continue; fi
  if diff -u "samples/$name.txt" <(printf '%s\n' "$out") >/dev/null; then echo "ok   sample $name"
  else echo "FAIL sample $name"; diff -u "samples/$name.txt" <(printf '%s\n' "$out") | head -20; fail=1; fi
done
[ $fail -eq 0 ] && echo "PASS: the Toaster is ready to be crowned." || { echo "FAIL: the crusts are burnt."; exit 1; }
