#!/usr/bin/env bash
# Run all of the Moth Synth's tests: the assembler and the song under Node, then the page in muted headless Chromium.
set -u
cd "$(dirname "$0")/../../.." || exit 1
status=0
node projects/moth-synth/test/synth.test.mjs || status=1
echo
node projects/moth-synth/test/browser.test.mjs || status=1
exit $status
