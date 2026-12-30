-- One saved total per finished day, so reports do not re-read old visits.
CREATE TABLE IF NOT EXISTS daily_totals (
  day TEXT PRIMARY KEY,
  visitors INTEGER NOT NULL,
  back INTEGER NOT NULL
) WITHOUT ROWID;

CREATE TABLE IF NOT EXISTS daily_breakdown (
  kind TEXT NOT NULL,
  day TEXT NOT NULL,
  name TEXT NOT NULL,
  n INTEGER NOT NULL,
  host TEXT, lat REAL, lon REAL,
  PRIMARY KEY (kind, day, name)
) WITHOUT ROWID;
