import { getDb, now } from "./db.js";

const json = (data, status = 200, headers = {}) =>
  Response.json(data, { status, headers: { "Cache-Control": "no-store", ...headers } });
const str = (v, max = 200) => String(v ?? "").slice(0, max);

const video = (r) => ({ ...r, hashtags: JSON.parse(r.hashtags || "[]"), is_active: !!r.is_active });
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
    : typeof data[c] === "boolean" ? Number(data[c]) : data[c]);
  const names = ["id", ...cols];
  const update = cols.length ? `DO UPDATE SET ${cols.map((c) => `${c}=excluded.${c}`).join(",")}` : "DO NOTHING";
  return {
    sql: `INSERT INTO ${table} (${names.join(",")}) VALUES (${names.map(() => "?").join(",")}) ON CONFLICT(id) ${update}`,
    args: [id, ...args],
  };
}

export async function handleApi(request, env, ctx, url) {
  const path = url.pathname;
  const method = request.method;
  if (path.startsWith("/api/admin/")) return handleAdmin(request, env, url);

  // Public feed, cached at the edge so visitors don't each hit the database
  if (path === "/api/feed" && method === "GET") {
    const cacheKey = new Request(url.origin + "/api/feed");
    const hit = await caches.default.match(cacheKey);
    if (hit) return hit;
    const db = getDb(env);
    const [v, c] = await db.batch(
      ["SELECT * FROM videos WHERE is_active = 1", "SELECT * FROM creators WHERE is_active = 1"], "read");
    const res = json({ videos: v.rows.map(video), creators: c.rows.map(creator) }, 200,
      { "Cache-Control": "public, max-age=120" });
    ctx.waitUntil(caches.default.put(cacheKey, res.clone()));
    return res;
  }

  if (method !== "POST" || request.headers.get("Origin") !== url.origin) return json({ error: "not found" }, 404);
  const b = await request.json().catch(() => null);
  if (!b) return json({ error: "bad body" }, 400);
  const db = getDb(env);

  if (path === "/api/like") {
    await db.execute({ sql: "UPDATE videos SET likes = MAX(0, likes + ?) WHERE id = ?",
      args: [b.like ? 1 : -1, str(b.id, 128)] });
    return json({ ok: true });
  }

  if (path === "/api/view") {
    const id = str(b.video_id, 128);
    const fields = ["userId", "user_agent", "device_type", "app_type", "referral_group", "referrer_host",
      "utm_source", "utm_medium", "utm_campaign", "landing_page", "referrer", "country_source"];
    // One transaction. A deleted video gets no event.
    await db.batch([
      { sql: "UPDATE videos SET views = views + 1, last_viewed = ? WHERE id = ?", args: [now(), id] },
      { sql: `INSERT INTO events (id, event_type, video_id, country, ${fields.join(",")})
              SELECT ?, 'video_view', id, ?, ${fields.map(() => "?").join(",")} FROM videos WHERE id = ?`,
        args: [crypto.randomUUID(), request.cf?.country || "ZZ", ...fields.map((f) => str(b[f], 300)), id] },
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
    data.lastActive = now();
    const inc = (k) => Math.max(-1, Math.min(Number(b[k]) || 0, k === "watchSeconds" ? 3600 : 1));
    const stmts = [upsert("users", id, data)];
    if (b.watchSeconds || b.completed || b.saveDelta || b.downloadDelta) {
      stmts.push({
        sql: `UPDATE users SET totalDurationSeconds = totalDurationSeconds + ?, videosWatched = videosWatched + ?,
              totalSaves = totalSaves + ?, totalDownloads = totalDownloads + ? WHERE id = ?`,
        args: [inc("watchSeconds"), inc("completed"), inc("saveDelta"), inc("downloadDelta"), id],
      });
    }
    await db.batch(stmts, "write");
    return json({ ok: true });
  }
  return json({ error: "not found" }, 404);
}

async function handleAdmin(request, env, url) {
  try {
    return await handleAdminInner(request, env, url);
  } catch (e) {
    console.error("Admin API error:", e);
    return json({ error: e instanceof Error ? e.message : String(e) }, 500);
  }
}

async function handleAdminInner(request, env, url) {
  const db = getDb(env);
  const method = request.method;
  const [, , , resource, ...rest] = url.pathname.split("/");
  const id = rest.length ? decodeURIComponent(rest.join("/")) : null;
  const body = method === "POST" || method === "PATCH" ? await request.json() : null;
  const q = async (sql, args = []) => (await db.execute({ sql, args })).rows;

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
      return json(rows.length ? JSON.parse(rows[0].value) : null);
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
    return json(rows.map((r) => ({ id: r.key.slice(id.length + 1), ...JSON.parse(r.value) })));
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
