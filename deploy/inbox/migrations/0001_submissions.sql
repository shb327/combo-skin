-- What visitors send, until the local API collects it (spec 038).
CREATE TABLE submissions (
  seq INTEGER PRIMARY KEY AUTOINCREMENT,
  id TEXT NOT NULL UNIQUE,
  kind TEXT NOT NULL,
  body TEXT NOT NULL,          -- JSON
  received_at INTEGER NOT NULL -- Unix seconds
);

-- One row per stored submission, for the limits. `visitor` is a code, never an address, and
-- nothing here says which submission it was.
CREATE TABLE attempts (
  visitor TEXT NOT NULL,
  at INTEGER NOT NULL
);
CREATE INDEX attempts_visitor_at ON attempts (visitor, at);
CREATE INDEX attempts_at ON attempts (at);
