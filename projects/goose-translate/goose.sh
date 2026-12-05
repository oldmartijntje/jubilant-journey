#!/usr/bin/env bash
# The Gerald Translation Service: translate a web page into Goose.
#   bash projects/goose-translate/goose.sh page.html [bloop] > goose.html
set -euo pipefail
here="$(cd "$(dirname "$0")" && pwd)"
[[ $# -ge 1 ]] || { echo "usage: goose.sh page.html [bloop]" >&2; exit 2; }
exec xsltproc --html --nonet --stringparam bloop "$([[ "${2:-}" == bloop ]] && echo 1 || echo 0)" "$here/goose.xsl" "$1" 2>/dev/null
