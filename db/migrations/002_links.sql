CREATE TABLE IF NOT EXISTS links (
  slug TEXT PRIMARY KEY,
  path TEXT NOT NULL,
  created_at TEXT DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ','now'))
);
CREATE TABLE IF NOT EXISTS link_clicks (
  day TEXT NOT NULL, slug TEXT NOT NULL, country TEXT NOT NULL,
  n INTEGER NOT NULL DEFAULT 0,
  PRIMARY KEY (day, slug, country)
);
