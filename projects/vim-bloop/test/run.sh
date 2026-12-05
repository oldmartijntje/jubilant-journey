#!/bin/sh
# Bloop's check-up: headless Vim, no vimrc, no viminfo, no swap files, 60s timeout.
# The runtimepath is only this plugin plus Vim's own runtime, so ~/.vim is never read.
cd "$(dirname "$0")/.." || exit 1
here=$(pwd)
BLOOP_TEST_OUT=$(mktemp "${TMPDIR:-/tmp}/bloop-test.XXXXXX")
export BLOOP_TEST_OUT
timeout 60 vim -N -u NONE -U NONE -i NONE -n -Es \
  --cmd "set rtp=$here,\$VIMRUNTIME packpath= noundofile nobackup nowritebackup" \
  --cmd "runtime plugin/bloop.vim" \
  -S test/test_bloop.vim </dev/null
status=$?
cat "$BLOOP_TEST_OUT"
rm -f "$BLOOP_TEST_OUT"
[ $status -eq 124 ] && echo "TIMEOUT: Bloop fell asleep"
exit $status
