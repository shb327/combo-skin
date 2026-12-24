-- How often things on the site are used, as daily totals until the local API collects them
-- (spec 041). Without a rowid, a total is one row written instead of two.
CREATE TABLE counts (
  day TEXT NOT NULL,           -- UTC, 2026-12-24
  event TEXT NOT NULL,
  target TEXT NOT NULL,        -- empty for an event without one
  n INTEGER NOT NULL,
  PRIMARY KEY (day, event, target)
) WITHOUT ROWID;

-- What each day has used of the database's daily limits.
CREATE TABLE count_days (
  day TEXT PRIMARY KEY,
  written INTEGER NOT NULL,    -- rows written by counting
  totals INTEGER NOT NULL,     -- different totals
  removed INTEGER NOT NULL,    -- rows removed on this day
  is_full INTEGER NOT NULL
) WITHOUT ROWID;
