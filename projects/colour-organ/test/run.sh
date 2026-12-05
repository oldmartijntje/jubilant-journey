#!/usr/bin/env bash
# Run all of the Colour Organ's tests: the brain under Node, then the page in muted headless Chromium.
set -u
cd "$(dirname "$0")/../../.." || exit 1
status=0
node projects/colour-organ/test/organ.test.mjs || status=1
echo
node projects/colour-organ/test/browser.test.mjs || status=1
exit $status
