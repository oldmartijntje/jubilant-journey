#!/usr/bin/env bash
# Run all of Pocket Moth's tests: the physics under Node, then the page in muted headless Chromium dressed as a phone.
set -u
cd "$(dirname "$0")/../../.." || exit 1
status=0
node projects/pocket-moth/test/physics.test.mjs || status=1
echo
node projects/pocket-moth/test/browser.test.mjs || status=1
exit $status
