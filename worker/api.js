import { getDb, now } from "./db.js";
import * as reports from "./reports.js";

const json = (data, status = 200, headers = {}) =>
  Response.json(data, { status, headers: { "Cache-Control": "no-store", ...headers } });
const str = (v, max = 200) => String(v ?? "").slice(0, max);

// One bad row must never break the whole list
const safeJson = (s, fallback) => { try { return JSON.parse(s) ?? fallback; } catch { return fallback; } };
const video = (r) => ({ ...r, hashtags: safeJson(r.hashtags, []), is_active: !!r.is_active });
const creator = (r) => ({ ...r, is_active: !!r.is_active });

const COLS = {
  videos: ["direct_url", "page_url", "source_webpage", "creatorId", "category", "caption", "hashtags",
    "is_active", "views", "likes", "created_at"],
  creators: ["username", "avatarUrl", "bio", "followers", "following", "likesTotal", "category", "is_active"],
  users: ["userId", "country", "countrySource", "deviceType", "appType", "isPWA", "trafficSource",
    "referralGroup", "referrerHost", "utmSource", "utmMedium", "utmCampaign", "landingPage",
    "currentPage", "status", "authProvider", "totalDurationSeconds", "videosWatched", "totalSaves",
    "totalDownloads", "lastActive", "firstSeen"],
};

// Merge-style write: only the fields that were sent are changed
function upsert(table, id, data) {
  const cols = COLS[table].filter((c) => data[c] !== undefined);
  const args = cols.map((c) => Array.isArray(data[c]) ? JSON.stringify(data[c])
    : typeof data[c] === "boolean" ? Number(data[c])
    : data[c] !== null && typeof data[c] === "object" ? JSON.stringify(data[c]) : data[c]);
  const names = ["id", ...cols];
  const update = cols.length ? `DO UPDATE SET ${cols.map((c) => `${c}=excluded.${c}`).join(",")}` : "DO NOTHING";
  return {
    sql: `INSERT INTO ${table} (${names.join(",")}) VALUES (${names.map(() => "?").join(",")}) ON CONFLICT(id) ${update}`,
    args: [id, ...args],
  };
}

const clamp = (v, max) => Math.max(0, Math.min(Math.floor(Number(v)) || 0, max));
const guestId = (v) => {
  const s = str(v, 128);
  return !s || s === "ANONYMOUS" || s.startsWith("guest_") ? s || "ANONYMOUS" : `guest_${s}`;
};

async function feed(env, ctx, url) {
  const fresh = new Request(url.origin + "/api/feed");
  const stale = new Request(url.origin + "/api/__stale/feed");
  const hit = await caches.default.match(fresh);
  if (hit) return hit;
  try {
    const [v, c] = await getDb(env).batch(
      ["SELECT * FROM videos WHERE is_active = 1", "SELECT * FROM creators WHERE is_active = 1"], "read");
    const body = { videos: v.rows.map(video), creators: c.rows.map(creator) };
    const res = json(body, 200, { "Cache-Control": "public, max-age=120" });
    ctx.waitUntil(Promise.all([
      caches.default.put(fresh, res.clone()),
      caches.default.put(stale, json(body, 200, { "Cache-Control": "public, max-age=86400" })),
    ]));
    return res;
  } catch (e) {
    // Database down: serve the last good copy if this location still has one
    const old = await caches.default.match(stale);
    if (old) { console.error("feed: serving stale copy:", e.message); return old; }
    throw e;
  }
}

async function health(env) {
  const r = await getDb(env).execute("SELECT value FROM kv WHERE key = 'system/cron'");
  const last = r.rows.length ? safeJson(r.rows[0].value, {}).at : null;
  const cronLate = !!last && Date.now() - Date.parse(last) > 26 * 36e5;
  return json({ ok: !cronLate, lastCron: last }, cronLate ? 503 : 200);
}

export async function handleApi(request, env, ctx, url) {
  const path = url.pathname;
  const method = request.method;
  if (path.startsWith("/api/admin/")) return handleAdmin(request, env, ctx, url);
  if (path === "/api/feed" && method === "GET") return feed(env, ctx, url);
  if (path === "/api/health" && method === "GET") return health(env);

  if (method !== "POST" || request.headers.get("Origin") !== url.origin) return json({ error: "not found" }, 404);
  if (env.LIMITER) {
    const { success } = await env.LIMITER.limit({ key: `${request.headers.get("CF-Connecting-IP")}:${path}` });
    if (!success) return json({ error: "slow down" }, 429);
  }
  const text = await request.text();
  const b = text.length <= 8000 ? safeJson(text, null) : null;
  if (!b || typeof b !== "object") return json({ error: "bad body" }, 400);
  const db = getDb(env);
  const day = now().slice(0, 10);

  if (path === "/api/like") {
    await db.execute({ sql: "UPDATE videos SET likes = MAX(0, likes + ?) WHERE id = ?",
      args: [b.like ? 1 : -1, str(b.id, 128)] });
    return json({ ok: true });
  }

  if (path === "/api/view") {
    const id = str(b.video_id, 128);
    const fields = ["userId", "user_agent", "device_type", "app_type", "referral_group", "referrer_host",
      "utm_source", "utm_medium", "utm_campaign", "landing_page", "referrer", "country_source"];
    const values = fields.map((f) => (f === "userId" ? guestId(b[f]) : str(b[f], 300)));
    await db.batch([
      { sql: "UPDATE videos SET views = views + 1, last_viewed = ? WHERE id = ?", args: [now(), id] },
      { sql: `INSERT INTO events (id, event_type, video_id, country, ${fields.join(",")})
              SELECT ?, 'video_view', id, ?, ${fields.map(() => "?").join(",")} FROM videos WHERE id = ?`,
        args: [crypto.randomUUID(), request.cf?.country || "ZZ", ...values, id] },
      { sql: `INSERT INTO video_daily (day, video_id, views) SELECT ?, id, 1 FROM videos WHERE id = ?
              ON CONFLICT(day, video_id) DO UPDATE SET views = views + 1`, args: [day, id] },
    ], "write");
    return json({ ok: true });
  }

  if (path === "/api/user") {
    const id = str(b.userId, 128);
    if (!id) return json({ error: "no id" }, 400);
    const data = {};
    for (const c of COLS.users) if (typeof b[c] === "string" || typeof b[c] === "boolean") data[c] = str(b[c]);
    if (typeof b.isPWA === "boolean") data.isPWA = b.isPWA;
    for (const c of ["firstSeen", "totalDurationSeconds", "videosWatched", "totalSaves", "totalDownloads"]) delete data[c];
    if (request.cf?.country) data.country = request.cf.country;
    data.lastActive = now();
    const stmts = [upsert("users", id, data)];
    const add = [clamp(b.watchSeconds, 3600), clamp(b.completed, 20), clamp(b.saveDelta, 1), clamp(b.downloadDelta, 1)];
    if (add.some(Boolean)) {
      stmts.push({
        sql: `UPDATE users SET totalDurationSeconds = totalDurationSeconds + ?, videosWatched = videosWatched + ?,
              totalSaves = totalSaves + ?, totalDownloads = totalDownloads + ? WHERE id = ?`,
        args: [...add, id],
      });
    }
    // Optional per-video watch totals: videos: [{ id, seconds, completes }]
    for (const item of Array.isArray(b.videos) ? b.videos.slice(0, 20) : []) {
      const seconds = clamp(item?.seconds, 3600);
      const completes = clamp(item?.completes, 20);
      if (!seconds && !completes) continue;
      stmts.push({
        sql: `INSERT INTO video_daily (day, video_id, watch_seconds, completes)
              SELECT ?, id, ?, ? FROM videos WHERE id = ?
              ON CONFLICT(day, video_id) DO UPDATE SET
              watch_seconds = watch_seconds + excluded.watch_seconds, completes = completes + excluded.completes`,
        args: [day, seconds, completes, str(item.id, 128)],
      });
    }
    await db.batch(stmts, "write");
    return json({ ok: true });
  }
  return json({ error: "not found" }, 404);
}

// Adds many videos at once: POST /api/admin/videos/bulk { items: [...] }
async function bulkVideos(db, body) {
  const items = Array.isArray(body?.items) ? body.items.slice(0, 2000) : [];
  const good = items.filter((v) => v && typeof v.id === "string" && v.id && v.id !== "bulk"
    && /^https?:\/\//.test(v.direct_url));
  for (let i = 0; i < good.length; i += 100) {
    await db.batch(good.slice(i, i + 100).map((v) => upsert("videos", v.id, v)), "write");
  }
  return json({ saved: good.length, skipped: items.length - good.length });
}

// Daily documents in the old shape, built from the counters. Older stored days are kept.
async function dailyDocs(db, day) {
  const [old, live] = await db.batch([
    { sql: "SELECT key, value FROM kv WHERE key >= ? AND key < ?",
      args: day ? [`daily_analytics/${day}`, `daily_analytics/${day}\u0001`] : ["daily_analytics/", "daily_analytics0"] },
    { sql: `SELECT day, metric, n FROM stats ${day ? "WHERE day = ?" : ""}`, args: day ? [day] : [] },
  ], "read");
  const docs = {};
  for (const r of old.rows) {
    const id = r.key.slice("daily_analytics/".length);
    docs[id] = { ...safeJson(r.value, {}), id, date: id };
  }
  const groups = { countries: "countries", devices: "deviceTypes", sources: "trafficSources" };
  const built = {};
  for (const { day: id, metric, n } of live.rows) {
    const d = (built[id] ||= { id, date: id, pageViews: 0, uniqueVisitors: [], countries: {}, deviceTypes: {}, trafficSources: {} });
    const [group, ...rest] = metric.split(".");
    if (metric === "pageviews") d.pageViews = n;
    // The admin only counts this list, it never reads the entries
    else if (metric === "visitors") d.uniqueVisitors = Array(Math.min(n, 100000)).fill("");
    else if (groups[group]) d[groups[group]][rest.join(".")] = n;
  }
  return Object.values({ ...docs, ...built });
}

// Totals done in SQL, so results stay small however big the tables grow
async function summary(db, url) {
  const days = Math.max(1, Math.min(Number(url.searchParams.get("days")) || 30, 365));
  const since = new Date(Date.now() - (days - 1) * 864e5).toISOString().slice(0, 10);
  const [daily, top, countries, referrers, users] = await db.batch([
    { sql: `SELECT day, SUM(views) AS views, SUM(watch_seconds) AS watchSeconds, SUM(completes) AS completes
            FROM video_daily WHERE day >= ? GROUP BY day ORDER BY day`, args: [since] },
    { sql: `SELECT video_id, SUM(views) AS views, SUM(watch_seconds) AS watchSeconds
            FROM video_daily WHERE day >= ? GROUP BY video_id ORDER BY views DESC LIMIT 20`, args: [since] },
    { sql: `SELECT country, COUNT(*) AS n FROM events WHERE event_type = 'video_view' AND timestamp >= ?
            GROUP BY country ORDER BY n DESC LIMIT 20`, args: [since] },
    { sql: `SELECT referrer_host, COUNT(*) AS n FROM events WHERE event_type = 'video_view' AND timestamp >= ?
            GROUP BY referrer_host ORDER BY n DESC LIMIT 20`, args: [since] },
    "SELECT COUNT(*) AS n FROM users",
  ], "read");
  return json({ days, daily: daily.rows, topVideos: top.rows, countries: countries.rows,
    referrers: referrers.rows, totalUsers: users.rows[0].n });
}

async function handleAdmin(request, env, ctx, url) {
  if (request.method !== "GET" && request.headers.get("Origin") !== url.origin) return json({ error: "forbidden" }, 403);

  // The events list is heavy to read, so reuse it for 15 minutes
  const cacheable = request.method === "GET" && url.pathname === "/api/admin/events";
  const cacheKey = new Request(`${url.origin}/api/__cache${url.pathname}${url.search}`);
  if (cacheable) {
    const hit = await caches.default.match(cacheKey);
    if (hit) return new Response(hit.body, { headers: { "Content-Type": "application/json", "Cache-Control": "no-store" } });
  }
  const res = await handleAdminInner(request, env, url);
  if (cacheable && res.ok) {
    const copy = res.clone();
    ctx.waitUntil(caches.default.put(cacheKey,
      new Response(copy.body, { headers: { "Content-Type": "application/json", "Cache-Control": "max-age=900" } })));
  }
  // Show video changes to visitors without waiting for the cache to expire
  if (request.method !== "GET" && /\/admin\/(videos|creators)/.test(url.pathname)) {
    ctx.waitUntil(caches.default.delete(new Request(url.origin + "/api/feed")));
  }
  return res;
}

async function handleAdminInner(request, env, url) {
  const db = getDb(env);
  const method = request.method;
  const [, , , resource, ...rest] = url.pathname.split("/");
  const id = rest.length ? decodeURIComponent(rest.join("/")) : null;
  const body = method === "POST" || method === "PATCH" ? await request.json() : null;
  const q = async (sql, args = []) => (await db.execute({ sql, args })).rows;

  if (resource === "kvlist" && id === "daily_analytics") return json(await dailyDocs(db));
  if (resource === "kv" && id?.startsWith("daily_analytics/") && method === "GET") {
    return json((await dailyDocs(db, id.slice("daily_analytics/".length)))[0] ?? null);
  }
  if (resource === "videos" && id === "bulk" && method === "POST") return bulkVideos(db, body);
  if (resource === "summary" && method === "GET") return summary(db, url);

  if (resource === "report" && method === "GET") return json(await reports.report(q, url));
  if (resource === "country" && method === "GET") return json(await reports.countryDetail(q, url, id));
  if (resource === "report-content" && method === "GET") return json(await reports.contentReport(q, url));
  if (resource === "retention" && method === "GET") return json(await reports.retention(q, url));
  if (resource === "live" && method === "GET") return json(await reports.live(q));
  if (resource === "links") {
    const out = await reports.links(q, url, method, id, body);
    return out ? json(out) : json({ error: "use a-z, 0-9, _ for the name and a path on this site" }, 400);
  }

  if (COLS[resource]) {
    if (method === "GET") {
      const order = resource === "users" ? "ORDER BY lastActive DESC LIMIT 5000" : "";
      const rows = await q(`SELECT * FROM ${resource} ${order}`);
      return json(resource === "videos" ? rows.map(video)
        : resource === "creators" ? rows.map(creator)
        : rows.map((r) => ({ ...r, isPWA: !!r.isPWA })));
    }
    if (method === "POST" || method === "PATCH") {
      const rowId = id || body.id || crypto.randomUUID();
      await db.execute(upsert(resource, rowId, body));
      return json({ id: rowId });
    }
    if (method === "DELETE") {
      const ids = id ? [id] : (await request.json()).ids;
      await db.batch(ids.map((i) => ({ sql: `DELETE FROM ${resource} WHERE id = ?`, args: [i] })), "write");
      return json({ ok: true });
    }
  }

  if (resource === "events" && method === "GET") {
    const days = Math.min(Number(url.searchParams.get("days")) || 90, 365);
    const limit = Math.min(Number(url.searchParams.get("limit")) || 20000, 20000);
    const since = new Date(Date.now() - days * 864e5).toISOString();
    const type = url.searchParams.get("type");
    return json(await q(
      `SELECT * FROM events WHERE ${type ? "event_type = ? AND" : ""} timestamp >= ? ORDER BY timestamp DESC LIMIT ?`,
      type ? [type, since, limit] : [since, limit]));
  }

  if (resource === "kv" && id) {
    if (method === "GET") {
      const rows = await q("SELECT value FROM kv WHERE key = ?", [id]);
      return json(rows.length ? safeJson(rows[0].value, null) : null);
    }
    if (method === "POST") {
      await q("INSERT INTO kv (key, value) VALUES (?, ?) ON CONFLICT(key) DO UPDATE SET value = json_patch(value, excluded.value)",
        [id, JSON.stringify(body)]);
      return json({ ok: true });
    }
  }

  // Lists kv documents by collection, e.g. /api/admin/kvlist/daily_analytics
  if (resource === "kvlist" && id) {
    const rows = await q("SELECT key, value FROM kv WHERE key >= ? AND key < ?", [`${id}/`, `${id}0`]);
    return json(rows.map((r) => ({ id: r.key.slice(id.length + 1), ...safeJson(r.value, {}) })));
  }

  // Returns the same nested shape as the old analytics documents
  if (resource === "stats") {
    const rows = await q("SELECT day, metric, n FROM stats WHERE day >= ?", [url.searchParams.get("since") || "0000"]);
    const days = {};
    for (const { day, metric, n } of rows) {
      const d = (days[day] ||= { day });
      const [a, ...b] = metric.split(".");
      if (b.length) (d[a] ||= {})[b.join(".")] = n;
      else d[a] = n;
    }
    return json(Object.values(days));
  }

  if (resource === "online") {
    const since = new Date(Date.now() - 180e3).toISOString();
    const rows = await q("SELECT COUNT(*) AS n FROM presence WHERE seen >= ?", [since]);
    return json({ online: rows[0].n });
  }
  return json({ error: "not found" }, 404);
}
