CREATE TABLE IF NOT EXISTS video_daily (
  day TEXT NOT NULL,
  video_id TEXT NOT NULL,
  views INTEGER NOT NULL DEFAULT 0,
  watch_seconds INTEGER NOT NULL DEFAULT 0,
  completes INTEGER NOT NULL DEFAULT 0,
  PRIMARY KEY (day, video_id)
);
CREATE INDEX IF NOT EXISTS idx_markers_expire ON markers(expireAt);

-- History from raw events. Rows that already exist are left alone.
INSERT OR IGNORE INTO video_daily (day, video_id, views)
SELECT substr(timestamp,1,10), video_id, COUNT(*) FROM events
WHERE event_type = 'video_view' AND video_id IS NOT NULL
GROUP BY 1, 2;

UPDATE events SET userId = 'guest_' || userId
WHERE userId <> '' AND userId <> 'ANONYMOUS' AND substr(userId,1,6) <> 'guest_';
