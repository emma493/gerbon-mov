CREATE TABLE IF NOT EXISTS videos (
  id TEXT PRIMARY KEY,
  direct_url TEXT NOT NULL DEFAULT '',
  page_url TEXT, source_webpage TEXT,
  creatorId TEXT, category TEXT, caption TEXT,
  hashtags TEXT NOT NULL DEFAULT '[]',
  is_active INTEGER NOT NULL DEFAULT 1,
  views INTEGER NOT NULL DEFAULT 0,
  likes INTEGER NOT NULL DEFAULT 0,
  status TEXT, status_error TEXT, hls_url TEXT, poster_url TEXT,
  created_at TEXT DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ','now')),
  last_viewed TEXT
);
CREATE INDEX IF NOT EXISTS idx_videos_active ON videos(is_active);

CREATE TABLE IF NOT EXISTS creators (
  id TEXT PRIMARY KEY,
  username TEXT, avatarUrl TEXT, bio TEXT,
  followers INTEGER, following INTEGER, likesTotal INTEGER,
  category TEXT,
  is_active INTEGER NOT NULL DEFAULT 1,
  created_at TEXT DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ','now'))
);

CREATE TABLE IF NOT EXISTS users (
  id TEXT PRIMARY KEY,
  userId TEXT, country TEXT, countrySource TEXT, deviceType TEXT, appType TEXT, isPWA INTEGER,
  trafficSource TEXT, referralGroup TEXT, referrerHost TEXT,
  utmSource TEXT, utmMedium TEXT, utmCampaign TEXT,
  landingPage TEXT, currentPage TEXT, status TEXT, authProvider TEXT,
  totalDurationSeconds INTEGER NOT NULL DEFAULT 0,
  videosWatched INTEGER NOT NULL DEFAULT 0,
  totalSaves INTEGER NOT NULL DEFAULT 0,
  totalDownloads INTEGER NOT NULL DEFAULT 0,
  notificationsSubscribed INTEGER,
  firstSeen TEXT DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ','now')),
  lastActive TEXT
);
CREATE INDEX IF NOT EXISTS idx_users_active ON users(lastActive);

CREATE TABLE IF NOT EXISTS events (
  id TEXT PRIMARY KEY,
  event_type TEXT, userId TEXT, video_id TEXT, user_agent TEXT,
  device_type TEXT, app_type TEXT, referral_group TEXT, referrer_host TEXT, referrer TEXT,
  utm_source TEXT, utm_medium TEXT, utm_campaign TEXT, landing_page TEXT,
  country TEXT, country_source TEXT, details TEXT,
  timestamp TEXT DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ','now'))
);
CREATE INDEX IF NOT EXISTS idx_events_time ON events(timestamp);
CREATE INDEX IF NOT EXISTS idx_events_type_time ON events(event_type, timestamp);

-- site_config, daily_analytics, admin_analytics, photo_links (JSON documents)
CREATE TABLE IF NOT EXISTS kv (key TEXT PRIMARY KEY, value TEXT NOT NULL);

-- Visitor analytics (replaces analytics shards, presence, avisits, apv)
CREATE TABLE IF NOT EXISTS stats (day TEXT, metric TEXT, n INTEGER NOT NULL DEFAULT 0, PRIMARY KEY (day, metric));
CREATE TABLE IF NOT EXISTS markers (id TEXT PRIMARY KEY, expireAt TEXT);
CREATE TABLE IF NOT EXISTS presence (id TEXT PRIMARY KEY, seen TEXT, page TEXT, country TEXT, device TEXT);
CREATE INDEX IF NOT EXISTS idx_presence_seen ON presence(seen);
