-- =====================================================================
--  THE WIGGLESWORTH LAND REGISTRY
--  Schema of Record, by Authority of Sir Bartholomew Wigglesworth III,
--  Registrar-General (Moth), Keeper of the Great Ledger.
--
--  Unit of area: the square moth-wing (sq mw). One grid cell on the
--  official plan is twelve (12) square moth-wings, by statute.
--
--  Run with:  PRAGMA foreign_keys = ON;   (registry.sh does this for you)
-- =====================================================================

PRAGMA foreign_keys = ON;

-- ---------------------------------------------------------------------
--  RESIDENTS: persons, geese, gremlins and corporate bodies of note
-- ---------------------------------------------------------------------
CREATE TABLE residents (
    id              INTEGER PRIMARY KEY,
    name            TEXT    NOT NULL UNIQUE COLLATE NOCASE,
    species         TEXT    NOT NULL,
    title           TEXT    NOT NULL DEFAULT 'Esq.',
    sigil           TEXT    NOT NULL UNIQUE CHECK (length(sigil) = 1),
    favourite_food  TEXT    NOT NULL CHECK (lower(favourite_food) <> 'kale')
) STRICT;

-- ---------------------------------------------------------------------
--  PARCELS: every room and corner of the Museum, surveyed by moth
--  (gx, gy, gw, gh) place the parcel on the official ASCII plan.
-- ---------------------------------------------------------------------
CREATE TABLE parcels (
    id          INTEGER PRIMARY KEY,
    code        TEXT    NOT NULL UNIQUE CHECK (length(code) = 3 AND code = upper(code)),
    name        TEXT    NOT NULL UNIQUE COLLATE NOCASE,
    description TEXT    NOT NULL DEFAULT '',
    gx          INTEGER NOT NULL CHECK (gx >= 0),
    gy          INTEGER NOT NULL CHECK (gy >= 0),
    gw          INTEGER NOT NULL CHECK (gw >= 6),   -- room for a label
    gh          INTEGER NOT NULL CHECK (gh >= 4),
    area_wings  INTEGER GENERATED ALWAYS AS (gw * gh * 12) STORED
) STRICT;

-- ---------------------------------------------------------------------
--  DEEDS: who holds which parcel, and for how long.
--  valid_to IS NULL means "to this day, and may it long continue".
-- ---------------------------------------------------------------------
CREATE TABLE deeds (
    id          INTEGER PRIMARY KEY,
    parcel_id   INTEGER NOT NULL REFERENCES parcels(id)   ON DELETE RESTRICT,
    owner_id    INTEGER NOT NULL REFERENCES residents(id) ON DELETE RESTRICT,
    valid_from  TEXT    NOT NULL CHECK (valid_from = date(valid_from)),
    valid_to    TEXT             CHECK (valid_to IS NULL OR (valid_to = date(valid_to) AND valid_to > valid_from)),
    basis       TEXT    NOT NULL CHECK (basis IN ('grant','purchase','gift','annexation',
                                                  'settlement','adverse possession','inheritance','honk')),
    transfer_id INTEGER REFERENCES transfers(id)
) STRICT;

CREATE INDEX deeds_by_parcel ON deeds(parcel_id, valid_from);

-- ---------------------------------------------------------------------
--  TRANSFERS: conveyances. Inserting one closes the seller's deed and
--  opens the buyer's (see trg_transfer_convey).
-- ---------------------------------------------------------------------
CREATE TABLE transfers (
    id              INTEGER PRIMARY KEY,
    parcel_id       INTEGER NOT NULL REFERENCES parcels(id),
    from_id         INTEGER NOT NULL REFERENCES residents(id),
    to_id           INTEGER NOT NULL REFERENCES residents(id),
    transferred_on  TEXT    NOT NULL CHECK (transferred_on = date(transferred_on)),
    price           INTEGER NOT NULL CHECK (price >= 0),
    currency        TEXT    NOT NULL CHECK (currency IN ('buttons','crumbs','semicolons','honks',
                                                         'sunbeam-minutes','IOUs','lamp-oil')),
    basis           TEXT    NOT NULL DEFAULT 'purchase'
                            CHECK (basis IN ('purchase','gift','annexation','settlement','inheritance','honk')),
    note            TEXT    NOT NULL DEFAULT '',
    CHECK (from_id <> to_id)
) STRICT;

-- ---------------------------------------------------------------------
--  EASEMENTS: rights over land one does not own
-- ---------------------------------------------------------------------
CREATE TABLE easements (
    id          INTEGER PRIMARY KEY,
    parcel_id   INTEGER NOT NULL REFERENCES parcels(id),
    holder_id   INTEGER NOT NULL REFERENCES residents(id),
    kind        TEXT    NOT NULL CHECK (kind IN ('right of way','right of flight','right of sill',
                                                 'right of browsing','right of honk')),
    purpose     TEXT    NOT NULL,
    granted_on  TEXT    NOT NULL CHECK (granted_on = date(granted_on)),
    UNIQUE (parcel_id, holder_id, kind)
) STRICT;

-- ---------------------------------------------------------------------
--  DISPUTES: the beating heart of any land registry
-- ---------------------------------------------------------------------
CREATE TABLE disputes (
    id              INTEGER PRIMARY KEY,
    parcel_id       INTEGER NOT NULL REFERENCES parcels(id),
    claimant_id     INTEGER NOT NULL REFERENCES residents(id),
    respondent_id   INTEGER NOT NULL REFERENCES residents(id),
    grounds         TEXT    NOT NULL CHECK (length(grounds) >= 5),
    filed_on        TEXT    NOT NULL CHECK (filed_on = date(filed_on)),
    status          TEXT    NOT NULL DEFAULT 'pending'
                            CHECK (status IN ('pending','upheld','dismissed','settled','referred to the pond')),
    ruling          TEXT,
    CHECK (claimant_id <> respondent_id),
    CHECK ((status = 'pending') = (ruling IS NULL))   -- a ruling, if and only if decided
) STRICT;

-- ---------------------------------------------------------------------
--  AUDIT LOG: written in ink. See trg_audit_* below.
-- ---------------------------------------------------------------------
CREATE TABLE audit_log (
    id          INTEGER PRIMARY KEY,
    logged_at   TEXT    NOT NULL DEFAULT (strftime('%Y-%m-%d %H:%M:%S','now')),
    event       TEXT    NOT NULL,
    detail      TEXT    NOT NULL
) STRICT;

-- =====================================================================
--  TRIGGERS OF STATE
-- =====================================================================

-- Kale is not land. -----------------------------------------------------
CREATE TRIGGER trg_parcel_no_kale_ins BEFORE INSERT ON parcels
WHEN lower(NEW.name) LIKE '%kale%' OR lower(NEW.description) LIKE '%kale%'
BEGIN
    SELECT RAISE(ABORT, 'REGISTRY REFUSES: kale is not land. Kale is not anything. Application incinerated.');
END;

CREATE TRIGGER trg_parcel_no_kale_upd BEFORE UPDATE OF name, description ON parcels
WHEN lower(NEW.name) LIKE '%kale%' OR lower(NEW.description) LIKE '%kale%'
BEGIN
    SELECT RAISE(ABORT, 'REGISTRY REFUSES: kale is not land. Kale is not anything. Application incinerated.');
END;

-- By Mayoral Decree No. 1, soup is not a recognised land use. ----------
CREATE TRIGGER trg_parcel_no_soup BEFORE INSERT ON parcels
WHEN lower(NEW.name) LIKE '%soup%'
BEGIN
    SELECT RAISE(ABORT, 'REGISTRY REFUSES: by Decree No. 1 of Mayor Mittens, soup is not a recognised land use.');
END;

-- No two deeds may cover the same parcel at the same time. --------------
CREATE TRIGGER trg_deed_no_overlap BEFORE INSERT ON deeds
WHEN EXISTS (
    SELECT 1 FROM deeds d
    WHERE d.parcel_id = NEW.parcel_id
      AND d.valid_from < COALESCE(NEW.valid_to, '9999-12-31')
      AND NEW.valid_from < COALESCE(d.valid_to, '9999-12-31')
)
BEGIN
    SELECT RAISE(ABORT, 'REGISTRY REFUSES: overlapping deed. That parcel already has a holder for that period. Kindly file a dispute like a civilised creature.');
END;

-- History is not revised. ----------------------------------------------
CREATE TRIGGER trg_deed_no_revision BEFORE UPDATE ON deeds
WHEN OLD.valid_to IS NOT NULL
  OR NEW.parcel_id <> OLD.parcel_id OR NEW.owner_id <> OLD.owner_id
  OR NEW.valid_from <> OLD.valid_from OR NEW.basis <> OLD.basis
BEGIN
    SELECT RAISE(ABORT, 'REGISTRY REFUSES: history is not revised. A closed deed stays closed; an owner stays who they were.');
END;

CREATE TRIGGER trg_deed_no_delete BEFORE DELETE ON deeds
BEGIN
    SELECT RAISE(ABORT, 'REGISTRY REFUSES: deeds are never deleted, merely superseded.');
END;

-- Transfers: payment in kale, selling what one does not own, time travel.
CREATE TRIGGER trg_transfer_no_kale BEFORE INSERT ON transfers
WHEN lower(NEW.currency) LIKE '%kale%' OR lower(NEW.note) LIKE '%kale%'
BEGIN
    SELECT RAISE(ABORT, 'REGISTRY REFUSES: payment in kale is not legal tender, nor legal, nor tender.');
END;

CREATE TRIGGER trg_transfer_seller_holds BEFORE INSERT ON transfers
WHEN NOT EXISTS (
    SELECT 1 FROM deeds d
    WHERE d.parcel_id = NEW.parcel_id AND d.owner_id = NEW.from_id AND d.valid_to IS NULL
)
BEGIN
    SELECT RAISE(ABORT, 'REGISTRY REFUSES: the seller does not hold that parcel. One cannot sell what one merely admires.');
END;

CREATE TRIGGER trg_transfer_no_time_travel BEFORE INSERT ON transfers
WHEN EXISTS (
    SELECT 1 FROM deeds d
    WHERE d.parcel_id = NEW.parcel_id AND d.valid_to IS NULL AND d.valid_from >= NEW.transferred_on
)
BEGIN
    SELECT RAISE(ABORT, 'REGISTRY REFUSES: a parcel may not be sold on or before the day it was acquired. This is not the Observatory.');
END;

-- The conveyance itself. --------------------------------------------------
CREATE TRIGGER trg_transfer_convey AFTER INSERT ON transfers
BEGIN
    UPDATE deeds SET valid_to = NEW.transferred_on
     WHERE parcel_id = NEW.parcel_id AND valid_to IS NULL;
    INSERT INTO deeds (parcel_id, owner_id, valid_from, basis, transfer_id)
    VALUES (NEW.parcel_id, NEW.to_id, NEW.transferred_on, NEW.basis, NEW.id);
END;

-- Easements: one may not hold a right of way over one's own carpet. -------
CREATE TRIGGER trg_easement_not_owner BEFORE INSERT ON easements
WHEN EXISTS (
    SELECT 1 FROM deeds d
    WHERE d.parcel_id = NEW.parcel_id AND d.owner_id = NEW.holder_id AND d.valid_to IS NULL
)
BEGIN
    SELECT RAISE(ABORT, 'REGISTRY REFUSES: one cannot hold an easement over one''s own carpet.');
END;

-- Disputes: once decided, decided. -----------------------------------------
CREATE TRIGGER trg_dispute_final BEFORE UPDATE ON disputes
WHEN OLD.status <> 'pending'
BEGIN
    SELECT RAISE(ABORT, 'REGISTRY REFUSES: that dispute has been decided. Appeals may be made to the pond.');
END;

-- The audit log is written in ink. ------------------------------------------
CREATE TRIGGER trg_audit_ink_upd BEFORE UPDATE ON audit_log
BEGIN
    SELECT RAISE(ABORT, 'REGISTRY REFUSES: the audit log is written in ink.');
END;

CREATE TRIGGER trg_audit_ink_del BEFORE DELETE ON audit_log
BEGIN
    SELECT RAISE(ABORT, 'REGISTRY REFUSES: the audit log is written in ink.');
END;

-- Audit writers. ------------------------------------------------------------
CREATE TRIGGER trg_audit_deed_open AFTER INSERT ON deeds
BEGIN
    INSERT INTO audit_log (event, detail)
    SELECT 'DEED OPENED',
           p.name || ' to ' || r.name || ' from ' || NEW.valid_from || ' (' || NEW.basis || ')'
      FROM parcels p, residents r WHERE p.id = NEW.parcel_id AND r.id = NEW.owner_id;
END;

CREATE TRIGGER trg_audit_deed_close AFTER UPDATE OF valid_to ON deeds
WHEN OLD.valid_to IS NULL AND NEW.valid_to IS NOT NULL
BEGIN
    INSERT INTO audit_log (event, detail)
    SELECT 'DEED CLOSED',
           p.name || ' held by ' || r.name || ' until ' || NEW.valid_to
      FROM parcels p, residents r WHERE p.id = NEW.parcel_id AND r.id = NEW.owner_id;
END;

CREATE TRIGGER trg_audit_transfer AFTER INSERT ON transfers
BEGIN
    INSERT INTO audit_log (event, detail)
    SELECT 'TRANSFER',
           p.name || ': ' || a.name || ' -> ' || b.name || ' for ' || NEW.price || ' ' || NEW.currency
           || ' on ' || NEW.transferred_on || ' (' || NEW.basis || ')'
      FROM parcels p, residents a, residents b
     WHERE p.id = NEW.parcel_id AND a.id = NEW.from_id AND b.id = NEW.to_id;
END;

CREATE TRIGGER trg_audit_easement AFTER INSERT ON easements
BEGIN
    INSERT INTO audit_log (event, detail)
    SELECT 'EASEMENT', r.name || ' granted ' || NEW.kind || ' over ' || p.name
      FROM parcels p, residents r WHERE p.id = NEW.parcel_id AND r.id = NEW.holder_id;
END;

CREATE TRIGGER trg_audit_dispute_filed AFTER INSERT ON disputes
BEGIN
    INSERT INTO audit_log (event, detail)
    SELECT 'DISPUTE FILED', '#' || NEW.id || ' ' || a.name || ' v. ' || b.name || ' re ' || p.name
      FROM parcels p, residents a, residents b
     WHERE p.id = NEW.parcel_id AND a.id = NEW.claimant_id AND b.id = NEW.respondent_id;
END;

CREATE TRIGGER trg_audit_dispute_ruled AFTER UPDATE OF status ON disputes
WHEN NEW.status <> OLD.status
BEGIN
    INSERT INTO audit_log (event, detail)
    VALUES ('DISPUTE RULED', '#' || NEW.id || ' ' || upper(NEW.status) || ': ' || COALESCE(NEW.ruling, ''));
END;

-- =====================================================================
--  VIEWS OF RECORD
-- =====================================================================

CREATE VIEW v_current_deeds AS
SELECT d.id AS deed_id, p.id AS parcel_id, p.code, p.name AS parcel, p.area_wings,
       r.id AS owner_id, r.name AS owner, r.title AS owner_title, r.sigil,
       d.valid_from, d.basis
  FROM deeds d
  JOIN parcels p   ON p.id = d.parcel_id
  JOIN residents r ON r.id = d.owner_id
 WHERE d.valid_to IS NULL;

CREATE VIEW v_disputes_pending AS
SELECT x.id, p.name AS parcel, a.name AS claimant, b.name AS respondent,
       x.grounds, x.filed_on,
       CAST(julianday('2026-12-05') - julianday(x.filed_on) AS INTEGER) AS days_festering
  FROM disputes x
  JOIN parcels p   ON p.id = x.parcel_id
  JOIN residents a ON a.id = x.claimant_id
  JOIN residents b ON b.id = x.respondent_id
 WHERE x.status = 'pending';

CREATE VIEW v_largest_landholders AS
SELECT RANK() OVER (ORDER BY SUM(area_wings) DESC) AS rank,
       owner, owner_title,
       COUNT(*)        AS parcels,
       SUM(area_wings) AS total_wings,
       ROUND(100.0 * SUM(area_wings) / (SELECT SUM(area_wings) FROM parcels), 1) AS pct_of_museum
  FROM v_current_deeds
 GROUP BY owner_id;

CREATE VIEW v_parcel_history AS
SELECT p.name AS parcel, r.name AS owner, d.valid_from, COALESCE(d.valid_to, 'present') AS valid_to,
       d.basis, t.price, t.currency, t.note
  FROM deeds d
  JOIN parcels p   ON p.id = d.parcel_id
  JOIN residents r ON r.id = d.owner_id
  LEFT JOIN transfers t ON t.id = d.transfer_id;

CREATE VIEW v_easements AS
SELECT e.id, p.name AS parcel, r.name AS holder, e.kind, e.purpose, e.granted_on,
       (SELECT owner FROM v_current_deeds c WHERE c.parcel_id = e.parcel_id) AS burdened_owner
  FROM easements e
  JOIN parcels p   ON p.id = e.parcel_id
  JOIN residents r ON r.id = e.holder_id;

-- The Official Plan, drawn entirely in SQL with a recursive CTE.
--   borders: + - |    owner sigils fill each room    ! = pending dispute
CREATE VIEW v_map AS
WITH RECURSIVE
  xs(x) AS (SELECT 0 UNION ALL SELECT x + 1 FROM xs WHERE x < (SELECT MAX(gx + gw) FROM parcels)),
  ys(y) AS (SELECT 0 UNION ALL SELECT y + 1 FROM ys WHERE y < (SELECT MAX(gy + gh) FROM parcels)),
  hits AS (
    SELECT xs.x, ys.y,
           (xs.x IN (p.gx, p.gx + p.gw)) AS on_v,
           (ys.y IN (p.gy, p.gy + p.gh)) AS on_h,
           CASE
             WHEN ys.y = p.gy + p.gh / 2 AND xs.x BETWEEN p.gx + 1 AND p.gx + 5
               THEN substr(' ' || p.code || ' ', xs.x - p.gx, 1)
             WHEN xs.x = p.gx + 1 AND ys.y = p.gy + 1
                  AND EXISTS (SELECT 1 FROM disputes d WHERE d.parcel_id = p.id AND d.status = 'pending')
               THEN '!'
             ELSE COALESCE((SELECT sigil FROM v_current_deeds c WHERE c.parcel_id = p.id), '?')
           END AS fill
      FROM xs CROSS JOIN ys
      LEFT JOIN parcels p
        ON xs.x BETWEEN p.gx AND p.gx + p.gw
       AND ys.y BETWEEN p.gy AND p.gy + p.gh
  ),
  cells AS (
    SELECT x, y,
           CASE
             WHEN MAX(on_v) AND MAX(on_h) THEN '+'
             WHEN MAX(on_h) THEN '-'
             WHEN MAX(on_v) THEN '|'
             ELSE COALESCE(MAX(fill), ' ')
           END AS ch
      FROM hits GROUP BY x, y
  )
SELECT y, group_concat(ch, '' ORDER BY x) AS line
  FROM cells GROUP BY y;
