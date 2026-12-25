-- One row per visitor per day. WITHOUT ROWID and no extra indexes: one visitor = one write.
CREATE TABLE IF NOT EXISTS visits (
  day TEXT NOT NULL,
  vid TEXT NOT NULL,
  is_return INTEGER NOT NULL DEFAULT 0,
  country TEXT, city TEXT, source TEXT, referrer TEXT,
  device TEXT, browser TEXT, os TEXT,
  PRIMARY KEY (day, vid)
) WITHOUT ROWID;
