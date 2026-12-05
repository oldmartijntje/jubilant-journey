#!/usr/bin/env bash
# Run all of the Robot Reception Desk's tests: the brain under Node, then the page in muted headless Chromium.
set -u
cd "$(dirname "$0")/../../.." || exit 1
status=0
node projects/robot-reception/test/desk.test.mjs || status=1
echo
node projects/robot-reception/test/browser.test.mjs || status=1
exit $status
