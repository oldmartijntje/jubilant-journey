#!/usr/bin/env bash
# test.sh -- the Royal Assay of the Royal Mint.
#   bash projects/royal-mint/test.sh
#  1. build (offline: no NuGet packages needed)
#  2. royal-mint --self-test (31 checks, in C#)
#  3. every sample coin in samples/ is struck again and must match to the last reed
set -uo pipefail
cd "$(dirname "$0")"
export DOTNET_CLI_TELEMETRY_OPTOUT=1 DOTNET_NOLOGO=1
dotnet build -nologo -v q >/dev/null || { echo "FAIL: the Mint would not build"; exit 1; }
mint=./bin/Debug/net10.0/royal-mint
fail=0

"$mint" --self-test || fail=1

# The recipes for the samples. Same seed, same coin.
declare -A recipe=(
  [porch-light]="--coin porch-light --seed 3"
  [hundredth-gallery]="--coin hundredth-gallery --seed 1"
  [semicolon-heist-bitten]="--coin semicolon-heist --seed 4 --bloop"
  [soup-ban-misprint]="--coin soup-ban --seed 2 --misprint"
  [lantern]="--commemorate 'Wick lights the lantern' --denomination 'one lantern' --seed 5"
)
regen=${1:-}
for name in "${!recipe[@]}"; do
  out=$(eval "$mint ${recipe[$name]} --no-ledger")
  if [ "$regen" == "--regenerate" ]; then printf '%s\n' "$out" > "samples/$name.txt"; echo "struck samples/$name.txt"; continue; fi
  if diff -u "samples/$name.txt" <(printf '%s\n' "$out") >/dev/null; then echo "ok   sample $name"
  else echo "FAIL sample $name"; diff -u "samples/$name.txt" <(printf '%s\n' "$out") | head -20; fail=1; fi
done
[ $fail -eq 0 ] && echo "PASS: the Royal Mint is sound." || { echo "FAIL: the Mint is mortified."; exit 1; }
