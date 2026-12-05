# Shared helpers for the Residents' Manual scripts. Source me.
MANUAL_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"

# Every page source, one per line, sorted by section then name.
pages() {
  ls "$MANUAL_DIR"/man[0-9]/*.[0-9] 2>/dev/null |
    awk -F/ '{print $NF "\t" $0}' |
    sort -t. -k2,2n -k1,1 | cut -f2
}

# name.N -> "name" and "N"
page_name() { local b; b=$(basename "$1"); echo "${b%.*}"; }
page_sect() { local b; b=$(basename "$1"); echo "${b##*.}"; }

# The NAME line's description, e.g. "a small gremlin that eats semicolons".
page_whatis() {
  awk '/^\.SH NAME/{f=1;next} f&&/^\.SH/{exit} f{print}' "$1" |
    tr '\n' ' ' | sed 's/.*\\- //; s/\\(.e/é/g; s/ *$//'
}
