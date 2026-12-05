#!/usr/bin/env bash
# =====================================================================
#  THE WIGGLESWORTH LAND REGISTRY: counter service
#  Sir Bartholomew Wigglesworth III, Registrar-General (Moth), presiding.
#
#  usage: ./registry.sh <command> [args]      ./registry.sh help
# =====================================================================
set -euo pipefail

HERE="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
DB="${LAND_REGISTRY_DB:-$HERE/registry.db}"
TODAY="${LAND_REGISTRY_TODAY:-$(date +%F)}"
W=66   # certificate width

# ------------------------------------------------------------ plumbing
# (foreign keys are per-connection in SQLite, so every call switches them on)
sql()  { sqlite3 -batch -bail -noheader -separator $'\t' "$DB" "PRAGMA foreign_keys = ON; $1"; }
esc()  { local s="${1//\'/\'\'}"; printf '%s' "$s"; }      # SQL-quote a value
die()  { echo "registry.sh: $*" >&2; exit 1; }
tidy() { sed -E 's/^(Parse |Runtime )?[Ee]rror[^:]*: //' <<<"$1"; }   # strip sqlite's own preamble

build() {
    rm -f "$DB"
    sqlite3 -batch -bail "$DB" < "$HERE/schema.sql"
    sqlite3 -batch -bail "$DB" < "$HERE/seed.sql"
}
ensure_db() { [[ -f "$DB" ]] || build; }

# Resolve a name (case-insensitive, prefix or substring) to exactly one row id.
resolve() {   # resolve <table> <text>
    local table="$1" q; q="$(esc "$2")"
    local hits
    hits="$(sql "SELECT id FROM $table WHERE name = '$q' COLLATE NOCASE;")"
    if [[ -z "$hits" ]]; then
        hits="$(sql "SELECT id FROM $table WHERE name LIKE '%$q%'
                     $( [[ $table == parcels ]] && echo "OR code = upper('$q')" );")"
    fi
    local n; n="$(grep -c . <<<"$hits" || true)"
    [[ "$n" -eq 1 ]] || {
        if [[ "$n" -eq 0 ]]; then die "the Registry knows of no ${table%s} called '$2'."
        else die "'$2' is ambiguous; the Registry will not guess. Be more specific."; fi
    }
    echo "$hits"
}

# ------------------------------------------------------------ certificate furniture
rule()   { printf '%*s\n' "$W" '' | tr ' ' "${1:-=}"; }
centre() { local t="$1"; local pad=$(( (W - ${#t}) / 2 )); (( pad < 0 )) && pad=0; printf '%*s%s\n' "$pad" '' "$t"; }
line()   { printf '  %s\n' "$*"; }
wrap()   { fold -s -w $((W - 6)) <<<"$*" | sed 's/^/      /'; }

header() {
    rule '='
    centre "THE WIGGLESWORTH LAND REGISTRY"
    centre "of the Sandbox Museum of Questionable Software"
    centre "~ by Authority, and with some Ceremony ~"
    rule '-'
    centre "$1"
    rule '='
}

seal() {
    echo
    line "Given under my hand and seal (a small scorch mark), $TODAY."
    echo
    line "        ____________________________________"
    line "        Sir Bartholomew Wigglesworth III"
    line "        Registrar-General (Moth), K.C.W."
    line "        Keeper of the Great Ledger"
    rule '='
}

# ------------------------------------------------------------ commands
cmd_deed() {
    [[ $# -ge 1 ]] || die "usage: deed <resident>"
    local rid; rid="$(resolve residents "$*")"
    local name title species
    IFS=$'\t' read -r name title species < <(sql "SELECT name, title, species FROM residents WHERE id=$rid;")
    header "CERTIFICATE OF TITLE"
    echo
    line "KNOW ALL CREATURES BY THESE PRESENTS that"
    echo
    centre "$name"
    centre "($title, $species)"
    echo
    local rows; rows="$(sql "SELECT code, parcel, area_wings, valid_from, basis
                             FROM v_current_deeds WHERE owner_id=$rid ORDER BY area_wings DESC;")"
    if [[ -z "$rows" ]]; then
        line "is hereby certified to hold NO LAND WHATSOEVER within the Museum,"
        line "and is advised that wishing very hard does not constitute a claim."
    else
        line "is the true and lawful holder of the following parcels:"
        echo
        local total=0
        while IFS=$'\t' read -r code parcel area from basis; do
            printf '    [%s]  %-28s %6s sq mw   since %s (%s)\n' "$code" "$parcel" "$area" "$from" "$basis"
            total=$((total + area))
        done <<<"$rows"
        echo
        line "Total holding: $total square moth-wings."
    fi
    local ease; ease="$(sql "SELECT kind, parcel FROM v_easements WHERE holder = '$(esc "$name")' ORDER BY id;")"
    if [[ -n "$ease" ]]; then
        echo; line "Together with the following easements:"
        while IFS=$'\t' read -r kind parcel; do line "    - a $kind over $parcel"; done <<<"$ease"
    fi
    local disp; disp="$(sql "SELECT id, parcel, claimant, respondent FROM v_disputes_pending
                             WHERE claimant = '$(esc "$name")' OR respondent = '$(esc "$name")' ORDER BY id;")"
    if [[ -n "$disp" ]]; then
        echo; line "SUBJECT TO the following disputes, pending:"
        while IFS=$'\t' read -r id parcel a b; do line "    - No. $id, $a v. $b, re $parcel"; done <<<"$disp"
    fi
    seal
}

cmd_parcel() {
    [[ $# -ge 1 ]] || die "usage: parcel <name or code>"
    local pid; pid="$(resolve parcels "$*")"
    local code name desc area
    IFS=$'\t' read -r code name desc area < <(sql "SELECT code, name, description, area_wings FROM parcels WHERE id=$pid;")
    header "OFFICIAL SEARCH OF THE REGISTER"
    echo
    line "Parcel:      [$code] $name"
    line "Area:        $area square moth-wings (surveyed by moth)"
    line "Description:"; wrap "$desc"
    local owner; owner="$(sql "SELECT owner || ' (' || owner_title || ')' FROM v_current_deeds WHERE parcel_id=$pid;")"
    line "Holder:      ${owner:-NONE (the Registry is alarmed)}"
    echo
    line "CHAIN OF TITLE:"
    while IFS=$'\t' read -r owner from to basis price cur; do
        printf '    %s .. %-10s %-34s %s\n' "$from" "$to" "$owner" "$basis${price:+, $price $cur}"
    done < <(sql "SELECT owner, valid_from, valid_to, basis, price, currency FROM v_parcel_history
                  WHERE parcel = (SELECT name FROM parcels WHERE id=$pid) ORDER BY valid_from;")
    local ease; ease="$(sql "SELECT e.holder, e.kind, e.purpose FROM v_easements e JOIN parcels p ON p.name = e.parcel
                 WHERE p.id=$pid ORDER BY e.id;")"
    if [[ -n "$ease" ]]; then
        echo; line "BURDENED BY EASEMENTS:"
        while IFS=$'\t' read -r holder kind purpose; do
            line "  - $holder: $kind"; wrap "$purpose"
        done <<<"$ease"
    fi
    local disp; disp="$(sql "SELECT d.id, a.name, d.status, d.grounds, COALESCE(d.ruling,'')
                             FROM disputes d JOIN residents a ON a.id = d.claimant_id
                             WHERE d.parcel_id=$pid ORDER BY d.id;")"
    if [[ -n "$disp" ]]; then
        echo; line "DISPUTES:"
        while IFS=$'\t' read -r id who status grounds ruling; do
            line "  - No. $id by $who [${status^^}]"; wrap "$grounds"
            [[ -n "$ruling" ]] && wrap "Ruling: $ruling"
        done <<<"$disp"
    fi
    seal
}

cmd_disputes() {
    local all="${1:-}"
    header "$( [[ $all == all ]] && echo 'CAUSE LIST: ALL DISPUTES' || echo 'CAUSE LIST: DISPUTES PENDING' )"
    local rows
    if [[ $all == all ]]; then
        rows="$(sql "SELECT d.id, p.name, a.name, b.name, d.grounds, d.filed_on, d.status, COALESCE(d.ruling,'')
                     FROM disputes d JOIN parcels p ON p.id=d.parcel_id
                     JOIN residents a ON a.id=d.claimant_id JOIN residents b ON b.id=d.respondent_id ORDER BY d.id;")"
    else
        rows="$(sql "SELECT id, parcel, claimant, respondent, grounds, filed_on,
                            'pending, festering ' || days_festering || ' days', ''
                     FROM v_disputes_pending ORDER BY id;")"
    fi
    [[ -n "$rows" ]] || { echo; line "No disputes. The Registry is deeply suspicious."; }
    while IFS=$'\t' read -r id parcel a b grounds filed status ruling; do
        [[ -n "$id" ]] || continue
        echo
        line "No. $id   $a  v.  $b"
        line "        re $parcel, filed $filed [$status]"
        wrap "$grounds"
        [[ -n "$ruling" ]] && wrap "RULING: $ruling"
    done <<<"$rows"
    seal
}

cmd_holders() {
    header "ROLL OF THE LARGEST LANDHOLDERS"
    echo
    printf '    %-4s %-34s %7s %10s %6s\n' "No." "Holder" "Parcels" "sq mw" "%"
    while IFS=$'\t' read -r rank owner n wings pct; do
        printf '    %-4s %-34s %7s %10s %6s\n' "$rank." "$owner" "$n" "$wings" "$pct"
    done < <(sql "SELECT rank, owner, parcels, total_wings, pct_of_museum FROM v_largest_landholders ORDER BY rank, owner;")
    seal
}

cmd_easements() {
    header "SCHEDULE OF EASEMENTS"
    while IFS=$'\t' read -r id parcel holder kind purpose owner; do
        echo
        line "No. $id  $holder: $kind over $parcel (held of ${owner})"
        wrap "$purpose"
    done < <(sql "SELECT id, parcel, holder, kind, purpose, burdened_owner FROM v_easements ORDER BY id;")
    seal
}

cmd_transfer() {
    [[ $# -ge 5 ]] || die "usage: transfer <parcel> <from> <to> <price> <currency> [YYYY-MM-DD] [note]"
    local pid fid tid
    pid="$(resolve parcels "$1")"; fid="$(resolve residents "$2")"; tid="$(resolve residents "$3")"
    local price="$4" cur="$5" on="${6:-$TODAY}" note="${7:-}"
    [[ "$price" =~ ^[0-9]+$ ]] || die "price must be a whole number of something. Not '$price'."
    local err
    if ! err="$(sql "INSERT INTO transfers (parcel_id, from_id, to_id, transferred_on, price, currency, note)
                     VALUES ($pid, $fid, $tid, '$(esc "$on")', $price, '$(esc "$cur")', '$(esc "$note")');" 2>&1)"; then
        header "NOTICE OF REFUSAL"
        echo; wrap "$(tidy "$err")"; seal; return 1
    fi
    local parcel from to
    IFS=$'\t' read -r parcel from to < <(sql "SELECT p.name, a.name, b.name FROM parcels p, residents a, residents b
                                             WHERE p.id=$pid AND a.id=$fid AND b.id=$tid;")
    header "MEMORANDUM OF CONVEYANCE"
    echo
    line "BE IT RECORDED that on $on"
    echo; centre "$from"; centre "did convey unto"; centre "$to"; echo
    line "the parcel known as $parcel,"
    line "for the consideration of $price $cur, receipt of which is acknowledged"
    line "(and, where crumbs, mostly eaten)."
    seal
}

cmd_dispute() {
    [[ $# -ge 3 ]] || die "usage: dispute <parcel> <claimant> <grounds...>"
    local pid cid; pid="$(resolve parcels "$1")"; cid="$(resolve residents "$2")"; shift 2
    local err
    if ! err="$(sql "INSERT INTO disputes (parcel_id, claimant_id, respondent_id, grounds, filed_on)
                     SELECT $pid, $cid, owner_id, '$(esc "$*")', '$TODAY' FROM v_current_deeds WHERE parcel_id=$pid;
                     SELECT last_insert_rowid();" 2>&1)"; then
        header "NOTICE OF REFUSAL"; echo; wrap "$(tidy "$err")"; seal; return 1
    fi
    header "DISPUTE ENTERED UPON THE CAUSE LIST"
    echo; line "Dispute No. $err has been entered and will be ignored in the usual order."
    seal
}

cmd_audit() {
    header "EXTRACT FROM THE AUDIT LOG (written in ink)"
    echo
    while IFS=$'\t' read -r id ev detail; do
        printf '  %4s  %-14s ' "$id" "$ev"; fold -s -w $((W - 24)) <<<"$detail" | sed '2,$s/^/                        /'
    done < <(sql "SELECT id, event, detail FROM audit_log ORDER BY id DESC LIMIT ${1:-25};" | tac)
    seal
}

cmd_map() {
    header "THE OFFICIAL PLAN OF THE MUSEUM"
    echo
    sql "SELECT line FROM v_map ORDER BY y;" | sed 's/^/  /'
    echo
    line "1 cell = 12 square moth-wings.   ! = dispute pending.   North is up (probably)."
    line "KEY:"
    while IFS=$'\t' read -r sigil name; do
        line "   '$sigil'  $name"
    done < <(sql "SELECT sigil, name FROM residents ORDER BY id;")
    seal
}

cmd_sql() { [[ $# -ge 1 ]] || die 'usage: sql "<query>"'; sqlite3 -batch -header -column "$DB" "PRAGMA foreign_keys = ON; $1"; }

cmd_help() {
    cat <<'EOF'
THE WIGGLESWORTH LAND REGISTRY: counter service

  ./registry.sh build                      (re)build registry.db from schema.sql + seed.sql
  ./registry.sh deed <resident>            certificate of title for a resident
  ./registry.sh parcel <name|code>         official search of a parcel (chain of title, etc.)
  ./registry.sh disputes [all]             the cause list
  ./registry.sh holders                    roll of the largest landholders
  ./registry.sh easements                  schedule of easements
  ./registry.sh transfer <parcel> <from> <to> <price> <currency> [date] [note]
  ./registry.sh dispute <parcel> <claimant> <grounds...>
  ./registry.sh audit [n]                  last n audit-log entries (default 25)
  ./registry.sh map                        the official ASCII plan of who owns what
  ./registry.sh sql "<query>"              speak to the ledger directly

Currencies: buttons crumbs semicolons honks sunbeam-minutes IOUs lamp-oil  (never kale)
Env: LAND_REGISTRY_DB (db path), LAND_REGISTRY_TODAY (date stamp)
EOF
}

# ------------------------------------------------------------ dispatch
cmd="${1:-help}"; shift || true
case "$cmd" in
    build)          build; echo "The Great Ledger has been bound afresh at $DB." ;;
    help|-h|--help) cmd_help ;;
    deed|parcel|disputes|holders|easements|transfer|dispute|audit|map|sql)
                    ensure_db; "cmd_$cmd" "$@" ;;
    *)              die "the Registry has no counter for '$cmd'. Try: help" ;;
esac
