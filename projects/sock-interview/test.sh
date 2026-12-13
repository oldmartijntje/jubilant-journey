#!/usr/bin/env bash
# test.sh -- checks A Sock Puppet's Job Interview.
#  1. php -l on every .php file;
#  2. php tests.php (the checks; exits 1 on any failure);
#  3. php render.php with nothing on stderr;
#  4. serves the page with php -S on 127.0.0.1 and fetches it once with curl.
# There is no PHP on Wick's machine, so locally this says so and stops;
# in CI (where $CI is set) a missing php is a failure.
set -euo pipefail
cd "$(dirname "$0")"

if ! command -v php >/dev/null 2>&1; then
    if [ -n "${CI:-}" ]; then
        echo "FAIL: php not found, and the runner promised one" >&2
        exit 1
    fi
    echo "SKIPPED: no php on this machine; the cloud runs the checks"
    exit 0
fi

php -v | head -1

echo "== php -l"
for f in *.php; do
    php -l "$f"
done

echo "== the checks"
php tests.php

echo "== the text version"
php render.php > out-text.txt 2> warnings.txt
if [ -s warnings.txt ]; then
    cat warnings.txt >&2
    echo "FAIL: render.php had something to say on stderr" >&2
    exit 1
fi

echo "== the page, served"
php -S 127.0.0.1:8080 -t . > server.log 2>&1 &
server=$!
trap 'kill "$server" 2>/dev/null || true' EXIT
for _ in $(seq 1 50); do
    if curl -fsS -o out-page.html http://127.0.0.1:8080/index.php 2>/dev/null; then break; fi
    sleep 0.1
done
grep -q 'Reticulating buttons' out-page.html
grep -q '<g class="puppeteer">' out-page.html
grep -q 'nods, very well' out-page.html
echo "PASS: Desmond was interviewed. Nobody mentioned it."
