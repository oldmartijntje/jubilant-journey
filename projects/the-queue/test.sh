#!/bin/sh
# test.sh - builds the queue and its test runner with every warning as an error, under the address and
# undefined-behaviour sanitizers when the compiler has them (realloc and a ring buffer deserve it), runs
# the tests and one evening. Everything is built into work/ (git-ignored).
set -eu
here=$(cd "$(dirname "$0")" && pwd)
work="$here/work"
mkdir -p "$work"
cc=${CC:-cc}
flags="-std=c11 -Wall -Wextra -pedantic -Werror -O1 -g"
san=""
if echo 'int main(void){return 0;}' | $cc -x c -fsanitize=address,undefined -o "$work/probe" - 2>/dev/null \
   && "$work/probe" 2>/dev/null; then
    san="-fsanitize=address,undefined -fno-omit-frame-pointer -fno-sanitize-recover=all"
    echo "sanitizers: address, undefined"
else
    echo "sanitizers: not available here (plain build)"
fi
rm -f "$work/probe"
$cc $flags $san -o "$work/test" "$here/test.c" "$here/office.c" "$here/queue.c"
$cc $flags $san -o "$work/queue" "$here/main.c" "$here/office.c" "$here/queue.c"
"$work/test"
"$work/queue" --seed 7 > /dev/null
"$work/queue" --diary > /dev/null
echo "the queue: built -Wall -Wextra -Werror clean, one evening run without complaint"
