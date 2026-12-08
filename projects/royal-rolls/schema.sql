-- The Royal Archive: the shelving plan.
-- Every commit is a scroll. The scrolls are catalogued thrice: once plainly (scrolls),
-- once by the files they touched (seals), and once in the great index (concordance),
-- which is an FTS5 table that knows "honking" and "honk" are the same noise.

CREATE TABLE meta (key TEXT PRIMARY KEY, value TEXT);

CREATE TABLE scrolls (
  id      INTEGER PRIMARY KEY,   -- 1 is the eldest scroll
  hash    TEXT NOT NULL,
  day     TEXT NOT NULL,         -- YYYY-MM-DD
  author  TEXT NOT NULL,         -- as git knows them
  moth    TEXT NOT NULL,         -- as the Archive knows them
  subject TEXT NOT NULL,
  body    TEXT NOT NULL
);

CREATE TABLE seals (            -- the files each scroll touched
  scroll  INTEGER NOT NULL REFERENCES scrolls(id),
  path    TEXT NOT NULL,
  gallery TEXT                  -- projects/<gallery>/..., or NULL for the main hall
);
CREATE INDEX seals_gallery ON seals(gallery);

CREATE TABLE residents (name TEXT PRIMARY KEY, query TEXT NOT NULL);
INSERT INTO residents VALUES
  ('Baron Gerald the goose', 'gerald OR goose OR honk'),
  ('Bloop the gremlin',      'bloop'),
  ('Mayor Mittens',          'mittens'),
  ('the Porch Light',        '"porch light" OR curfew'),
  ('the Royal Trifle',       'trifle'),
  ('soup',                   'soup'),
  ('the semicolon',          'semicolon'),
  ('the lamp',               'lamp');

CREATE VIRTUAL TABLE concordance USING fts5(
  subject, body, paths,
  tokenize = 'porter unicode61'
);

-- Who is mentioned in which scroll. Filled after loading (FTS5 MATCH may not live inside a view).
CREATE TABLE mentions (resident TEXT NOT NULL REFERENCES residents(name), scroll INTEGER NOT NULL);

-- Most-mentioned residents: how many scrolls speak of each.
CREATE VIEW most_mentioned AS
  SELECT r.name AS name, count(m.scroll) AS scrolls
  FROM residents r LEFT JOIN mentions m ON m.resident = r.name
  GROUP BY r.name ORDER BY scrolls DESC, name;

-- Busiest days.
CREATE VIEW busiest_days AS
  SELECT day, count(*) AS scrolls FROM scrolls GROUP BY day ORDER BY scrolls DESC, day DESC;

-- Each moth's commits.
CREATE VIEW moth_commits AS
  SELECT moth, count(*) AS scrolls, min(day) AS first_day, max(day) AS last_day
  FROM scrolls GROUP BY moth ORDER BY scrolls DESC, moth;

-- The galleries most often written about.
CREATE VIEW busiest_galleries AS
  SELECT gallery, count(DISTINCT scroll) AS scrolls
  FROM seals WHERE gallery IS NOT NULL
  GROUP BY gallery ORDER BY scrolls DESC, gallery;
