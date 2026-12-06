#!/usr/bin/env bash
# Run all of the Moth Jukebox's tests: the needle (MIDI reader) under Node, then the page in muted headless Chromium.
set -u
cd "$(dirname "$0")/../../.." || exit 1
status=0
node projects/moth-jukebox/test/midi.test.mjs || status=1
echo
node projects/moth-jukebox/test/browser.test.mjs || status=1
exit $status
