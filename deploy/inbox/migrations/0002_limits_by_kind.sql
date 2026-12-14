-- The limits count each kind of submission apart (spec 039). What was counted before is bug
-- reports, and so is what the Worker of spec 038 writes until the new one replaces it.
ALTER TABLE attempts ADD COLUMN kind TEXT NOT NULL DEFAULT 'bug';
DROP INDEX attempts_visitor_at;
DROP INDEX attempts_at;
CREATE INDEX attempts_kind_visitor_at ON attempts (kind, visitor, at);
CREATE INDEX attempts_kind_at ON attempts (kind, at);
CREATE INDEX submissions_kind ON submissions (kind);
