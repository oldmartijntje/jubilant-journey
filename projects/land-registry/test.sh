#!/usr/bin/env bash
# =====================================================================
#  THE WIGGLESWORTH LAND REGISTRY: Inspection of the Ledger
#  Builds a fresh database and proves the constraints, triggers and
#  views behave. Exits non-zero if any inspection fails.
# =====================================================================
set -uo pipefail

HERE="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
WORK="$(mktemp -d)"
trap 'rm -rf "$WORK"' EXIT
DB="$WORK/test.db"

pass=0; fail=0
ok()  { pass=$((pass + 1)); printf '  ok    %s\n' "$1"; }
bad() { fail=$((fail + 1)); printf '  FAIL  %s\n        %s\n' "$1" "$2"; }

q() { sqlite3 -batch -bail -noheader "$DB" "PRAGMA foreign_keys = ON; $1" 2>&1; }

expect_eq() {      # expect_eq <desc> <sql> <expected>
    local got; got="$(q "$2")"
    [[ "$got" == "$3" ]] && ok "$1" || bad "$1" "expected [$3], got [$got]"
}
expect_ok() {      # expect_ok <desc> <sql>
    local out; if out="$(q "$2")"; then ok "$1"; else bad "$1" "refused: $out"; fi
}
expect_refused() { # expect_refused <desc> <sql> <error pattern>
    local out
    if out="$(q "$2")"; then bad "$1" "was ACCEPTED (it should not have been)"
    elif grep -qi -- "$3" <<<"$out"; then ok "$1"
    else bad "$1" "refused, but with the wrong words: $out"; fi
}

echo "Binding a fresh ledger at $DB"
sqlite3 -batch -bail "$DB" < "$HERE/schema.sql" || { echo "schema failed"; exit 1; }
sqlite3 -batch -bail "$DB" < "$HERE/seed.sql"   || { echo "seed failed";   exit 1; }

echo; echo "-- the seed"
expect_eq "nine residents"                    "SELECT count(*) FROM residents;" "9"
expect_eq "fifteen parcels"                   "SELECT count(*) FROM parcels;"   "15"
expect_eq "25 deeds (15 grants + 10 by conveyance)" "SELECT count(*) FROM deeds;" "25"
expect_eq "every parcel has exactly one current deed" \
          "SELECT count(*) FROM (SELECT parcel_id FROM deeds WHERE valid_to IS NULL GROUP BY parcel_id HAVING count(*) = 1);" "15"
expect_eq "generated column: Grand Gallery is 24x6x12 sq mw" \
          "SELECT area_wings FROM parcels WHERE code = 'GAL';" "1728"
expect_eq "the Museum measures 13392 sq mw"   "SELECT sum(area_wings) FROM parcels;" "13392"
expect_eq "audit log wrote 64 entries during seeding" "SELECT count(*) FROM audit_log;" "64"
expect_eq "Lamp Alcove chain of title: Trustees, Dusty, Flutter" \
          "SELECT group_concat(owner, ',') FROM (SELECT owner FROM v_parcel_history WHERE parcel = 'The Lamp Alcove' ORDER BY valid_from);" \
          "The Trustees,Dusty,Flutter"

echo; echo "-- the views"
expect_eq "v_disputes_pending: Nos. 1 to 4" \
          "SELECT group_concat(id, ',') FROM (SELECT id FROM v_disputes_pending ORDER BY id);" "1,2,3,4"
expect_eq "v_disputes_pending: Bloop's shelf claim has festered 260 days" \
          "SELECT days_festering FROM v_disputes_pending WHERE id = 1;" "260"
expect_eq "v_largest_landholders: eight landholders (Dusty holds nothing)" \
          "SELECT count(*) FROM v_largest_landholders;" "8"
expect_eq "v_largest_landholders: the Trustees first, 6 parcels, 6048 sq mw" \
          "SELECT rank || '|' || owner || '|' || parcels || '|' || total_wings FROM v_largest_landholders WHERE rank = 1;" \
          "1|The Trustees|6|6048"
expect_eq "v_largest_landholders: Mrs Quireworth second, Mittens third" \
          "SELECT group_concat(owner, ',') FROM (SELECT owner FROM v_largest_landholders WHERE rank IN (2,3) ORDER BY rank);" \
          "Mrs Quireworth,Mayor Mittens"
expect_eq "v_largest_landholders: Gerald and Wick tie at 5th" \
          "SELECT group_concat(owner, ',') FROM (SELECT owner FROM v_largest_landholders WHERE rank = 5 ORDER BY owner);" \
          "Baron Gerald,Wick"
expect_eq "v_easements: Gerald's right of way to the pond burdens the Trustees" \
          "SELECT burdened_owner FROM v_easements WHERE holder = 'Baron Gerald' AND kind = 'right of way';" "The Trustees"
expect_eq "v_map: 19 rows of the plan, each 63 characters" \
          "SELECT count(*) || 'x' || min(length(line)) || '-' || max(length(line)) FROM v_map;" "19x63-63"
expect_eq "v_map: four '!' marks for four pending disputes" \
          "SELECT sum(length(line) - length(replace(line, '!', ''))) FROM v_map;" "4"
expect_eq "v_map: Bloop's semicolons fill the Burrow (and the Pond is disputed)" \
          "SELECT line FROM v_map WHERE y = 13;" "|!              |;;;;;;;|qqqqqqqqqqq|,,,,,,,|#################|"

echo; echo "-- kale and soup"
expect_refused "kale is not land (a parcel named kale)" \
    "INSERT INTO parcels (code, name, gx, gy, gw, gh) VALUES ('KAL', 'The Kale Patch', 70, 0, 6, 4);" "kale is not land"
expect_refused "kale is not land (even in the small print, in capitals)" \
    "INSERT INTO parcels (code, name, description, gx, gy, gw, gh) VALUES ('VEG', 'The Allotment', 'Mostly KALE', 70, 0, 6, 4);" "kale is not land"
expect_refused "kale is not land (renaming a parcel to kale)" \
    "UPDATE parcels SET name = 'Kale Corner' WHERE code = 'FOY';" "kale is not land"
expect_refused "payment in kale is not legal tender" \
    "INSERT INTO transfers (parcel_id, from_id, to_id, transferred_on, price, currency) VALUES (4, 2, 3, '2026-12-05', 9, 'kale');" "not legal tender"
expect_refused "no resident may name kale a favourite food (CHECK)" \
    "INSERT INTO residents (name, species, sigil, favourite_food) VALUES ('Impostor', 'gremlin', 'k', 'Kale');" "CHECK constraint failed"
expect_refused "by Decree No. 1, soup is not a land use" \
    "INSERT INTO parcels (code, name, gx, gy, gw, gh) VALUES ('SOU', 'The Soup Kitchen', 70, 0, 6, 4);" "soup is not a recognised land use"

echo; echo "-- deeds"
expect_refused "overlapping deed refused (a second current holder)" \
    "INSERT INTO deeds (parcel_id, owner_id, valid_from, basis) VALUES (4, 3, '2026-06-01', 'adverse possession');" "overlapping deed"
expect_refused "overlapping deed refused (squeezing into Dusty's old tenure)" \
    "INSERT INTO deeds (parcel_id, owner_id, valid_from, valid_to, basis) VALUES (14, 4, '2026-04-01', '2026-05-01', 'honk');" "overlapping deed"
expect_ok      "a non-overlapping historical deed is accepted (then rolled back)" \
    "BEGIN; INSERT INTO deeds (parcel_id, owner_id, valid_from, valid_to, basis) VALUES (1, 7, '2025-06-01', '2025-12-31', 'grant'); ROLLBACK;"
expect_refused "a deed that ends before it starts (CHECK)" \
    "INSERT INTO deeds (parcel_id, owner_id, valid_from, valid_to, basis) VALUES (1, 7, '2025-06-01', '2025-01-01', 'grant');" "CHECK constraint failed"
expect_refused "a nonsense date (CHECK)" \
    "INSERT INTO deeds (parcel_id, owner_id, valid_from, valid_to, basis) VALUES (1, 7, '2025-13-45', '2025-12-31', 'grant');" "CHECK constraint failed"
expect_refused "a deed to a resident who does not exist (FOREIGN KEY)" \
    "INSERT INTO deeds (parcel_id, owner_id, valid_from, valid_to, basis) VALUES (1, 99, '2025-01-01', '2025-02-01', 'grant');" "FOREIGN KEY constraint failed"
expect_refused "deeds are never deleted" \
    "DELETE FROM deeds WHERE id = 1;" "never deleted"
expect_refused "history is not revised (reopening a closed deed)" \
    "UPDATE deeds SET valid_to = NULL WHERE valid_to IS NOT NULL;" "history is not revised"
expect_refused "history is not revised (swapping the owner of a current deed)" \
    "UPDATE deeds SET owner_id = 3 WHERE parcel_id = 4 AND valid_to IS NULL;" "history is not revised"

echo; echo "-- transfers"
expect_refused "one cannot sell what one merely admires (Bloop selling the shelf)" \
    "INSERT INTO transfers (parcel_id, from_id, to_id, transferred_on, price, currency) VALUES (4, 3, 4, '2026-12-05', 9, 'semicolons');" "does not hold"
expect_refused "no selling before buying (time travel)" \
    "INSERT INTO transfers (parcel_id, from_id, to_id, transferred_on, price, currency) VALUES (5, 6, 5, '2026-02-01', 9, 'crumbs');" "This is not the Observatory"
expect_refused "no selling to oneself (CHECK)" \
    "INSERT INTO transfers (parcel_id, from_id, to_id, transferred_on, price, currency) VALUES (5, 6, 6, '2026-12-05', 9, 'crumbs');" "CHECK constraint failed"
expect_refused "no negative prices (CHECK)" \
    "INSERT INTO transfers (parcel_id, from_id, to_id, transferred_on, price, currency) VALUES (5, 6, 5, '2026-12-05', -3, 'crumbs');" "CHECK constraint failed"
expect_refused "no doubloons (CHECK)" \
    "INSERT INTO transfers (parcel_id, from_id, to_id, transferred_on, price, currency) VALUES (5, 6, 5, '2026-12-05', 3, 'doubloons');" "CHECK constraint failed"

echo; echo "-- easements, disputes, audit"
expect_refused "no easement over one's own carpet (Gerald over his Cloakroom)" \
    "INSERT INTO easements (parcel_id, holder_id, kind, purpose, granted_on) VALUES (6, 4, 'right of way', 'Through my own coats', '2026-12-05');" "own carpet"
expect_refused "a decided dispute stays decided" \
    "UPDATE disputes SET status = 'pending', ruling = NULL WHERE id = 8;" "Appeals may be made to the pond"
expect_refused "a pending dispute may not carry a ruling (CHECK)" \
    "INSERT INTO disputes (parcel_id, claimant_id, respondent_id, grounds, filed_on, ruling) VALUES (4, 3, 2, 'Because.', '2026-12-05', 'Yes');" "CHECK constraint failed"
expect_refused "no disputing with oneself (CHECK)" \
    "INSERT INTO disputes (parcel_id, claimant_id, respondent_id, grounds, filed_on) VALUES (6, 4, 4, 'Internal honking.', '2026-12-05');" "CHECK constraint failed"
expect_refused "the audit log is written in ink (no updates)" \
    "UPDATE audit_log SET detail = 'nothing happened' WHERE id = 1;" "written in ink"
expect_refused "the audit log is written in ink (no erasures)" \
    "DELETE FROM audit_log;" "written in ink"
expect_eq "refusals leave no trace: still 64 audit entries, 25 deeds" \
    "SELECT (SELECT count(*) FROM audit_log) || ',' || (SELECT count(*) FROM deeds);" "64,25"

echo; echo "-- a lawful conveyance"
expect_ok "the Trustees convey the Semicolon Shelf to Bloop for 9 semicolons" \
    "INSERT INTO transfers (parcel_id, from_id, to_id, transferred_on, price, currency, basis) VALUES (4, 2, 3, '2026-12-05', 9, 'semicolons', 'settlement');"
expect_eq "Bloop now holds the shelf"            "SELECT owner FROM v_current_deeds WHERE code = 'SEM';" "Bloop"
expect_eq "the Trustees' deed was closed that day" \
    "SELECT valid_to FROM deeds WHERE parcel_id = 4 AND owner_id = 2;" "2026-12-05"
expect_eq "the audit log gained TRANSFER, DEED CLOSED, DEED OPENED" \
    "SELECT group_concat(event, ',') FROM (SELECT event FROM audit_log WHERE id > 64 ORDER BY id);" \
    "TRANSFER,DEED CLOSED,DEED OPENED"
expect_eq "Bloop's holding grows to 1008 sq mw" \
    "SELECT total_wings FROM v_largest_landholders WHERE owner = 'Bloop';" "1008"
expect_eq "the plan now shows semicolons on the shelf (Bloop's old claim still pending)" \
    "SELECT substr(line, 42, 5) FROM v_map WHERE y = 1;" "!;;;;"

echo; echo "-- the counter (registry.sh)"
export LAND_REGISTRY_DB="$WORK/counter.db" LAND_REGISTRY_TODAY=2026-12-05
R="$HERE/registry.sh"
out="$("$R" build 2>&1)"     && ok "registry.sh build"           || bad "registry.sh build" "$out"
out="$("$R" deed bloop 2>&1)"; grep -q "Bloop's Burrow" <<<"$out" && grep -q "Wigglesworth III" <<<"$out" \
    && ok "deed bloop: a certificate naming the Burrow, duly signed" || bad "deed bloop" "$out"
out="$("$R" parcel pond 2>&1)"; grep -q "No. 2 by Baron Gerald \[PENDING\]" <<<"$out" \
    && ok "parcel pond: shows Gerald's pending claim" || bad "parcel pond" "$out"
out="$("$R" disputes 2>&1)"; [[ "$(grep -c '^  No\. ' <<<"$out")" == 4 ]] \
    && ok "disputes: four on the cause list" || bad "disputes" "$out"
out="$("$R" map 2>&1)"; grep -q '| SEM |' <<<"$out" \
    && ok "map: the plan is drawn" || bad "map" "$out"
if out="$("$R" transfer caf quireworth bloop 5 kale 2>&1)"; then bad "transfer in kale via the counter" "accepted!"
else grep -q "not legal tender" <<<"$out" && ok "transfer in kale via the counter: NOTICE OF REFUSAL" || bad "transfer in kale" "$out"; fi
out="$("$R" transfer caf quireworth bloop 5 crumbs 2026-12-05 "for the crumbs" 2>&1)"; grep -q "MEMORANDUM OF CONVEYANCE" <<<"$out" \
    && ok "transfer via the counter: memorandum issued" || bad "transfer via the counter" "$out"
out="$("$R" dispute "bloop's burrow" gerald "It is still near the pond." 2>&1)"; grep -q "Dispute No. 9" <<<"$out" \
    && ok "dispute via the counter (apostrophes and all)" || bad "dispute via the counter" "$out"
if out="$("$R" deed 'Robert); DROP TABLE deeds;--' 2>&1)"; then bad "unknown resident" "accepted"
else grep -q "knows of no resident" <<<"$out" && ok "unknown residents (and little Bobby Tables) are turned away" || bad "unknown resident" "$out"; fi
expect_eq "the deeds table survived Bobby" "SELECT count(*) > 0 FROM deeds;" "1"

echo
echo "Inspections passed: $pass   failed: $fail"
if (( fail > 0 )); then
    echo "The Registrar is DISPLEASED."; exit 1
fi
echo "The Registrar is satisfied. You may withdraw."
