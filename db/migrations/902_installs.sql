CREATE TABLE IF NOT EXISTS installs (
  id TEXT PRIMARY KEY,
  day TEXT NOT NULL,
  at TEXT NOT NULL,
  method TEXT, source TEXT, country TEXT, city TEXT,
  device TEXT, browser TEXT, os TEXT
);
CREATE INDEX IF NOT EXISTS installs_day ON installs (day);
