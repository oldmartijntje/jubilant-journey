#!/usr/bin/env bash
# Run all of Gerald's tests: his brain under Node, then the page in muted headless Chromium.
set -u
cd "$(dirname "$0")/../../.." || exit 1
status=0
node projects/shout-at-gerald/test/brain.test.mjs || status=1
echo
node projects/shout-at-gerald/test/browser.test.mjs || status=1
exit $status
