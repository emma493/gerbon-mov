import { getDb } from "./db.js";

const json = (data, status = 200, headers = {}) =>
  Response.json(data, { status, headers: { "Cache-Control": "no-store", ...headers } });

// One bad row must never break the whole list
const safeJson = (s, fallback) => { try { return JSON.parse(s) ?? fallback; } catch { return fallback; } };
const video = (r) => ({ ...r, hashtags: safeJson(r.hashtags, []), is_active: !!r.is_active });
const creator = (r) => ({ ...r, is_active: !!r.is_active });

const COLS = {
  videos: ["direct_url", "page_url", "source_webpage", "creatorId", "category", "caption", "hashtags",
    "is_active", "views", "likes", "created_at"],
  creators: ["username", "avatarUrl", "bio", "followers", "following", "likesTotal", "category", "is_active"],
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

export async function handleApi(request, env, ctx, url) {
  const path = url.pathname;
  if (path.startsWith("/api/admin/")) return handleAdmin(request, env, ctx, url);
  if (path === "/api/feed" && request.method === "GET") return feed(env, ctx, url);
  // Old cached pages still call these. Answer OK and save nothing.
  if (["/api/view", "/api/like", "/api/user"].includes(path)) return json({ ok: true });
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

// Repeat requests within a minute are served from memory, so they read no rows
const seen = new Map();

// Everything the admin Visitors page shows
async function visitors(db, url) {
  const hit = seen.get(url.search);
  if (hit && Date.now() - hit.at < 60_000) return json(hit.body);
  const days = Math.max(1, Math.min(Number(url.searchParams.get("days")) || 30, 365));
  const since = new Date(Date.now() - (days - 1) * 864e5).toISOString().slice(0, 10);
  const colMap = {
    countries: "country",
    cities: "city",
    referrers: "referrer",
    sources: "source",
    devices: "device",
    browsers: "browser",
    os: "os",
  };
  const names = Object.keys(colMap);
  const top = (col) => {
    const colName = colMap[col];
    const extra = col === "cities" ? ", AVG(lat) AS lat, AVG(lon) AS lon" : "";
    const limit = col === "countries" ? 250 : 20;
    return {
      sql: `SELECT ${colName} AS name, COUNT(*) AS n${extra} FROM visits WHERE day >= ? GROUP BY ${colName} ORDER BY n DESC LIMIT ${limit}`,
      args: [since],
    };
  };
  const [daily, ...rest] = await db.batch([
    { sql: `SELECT day, COUNT(*) AS visitors, SUM(is_return) AS back FROM visits
            WHERE day >= ? GROUP BY day ORDER BY day DESC`, args: [since] },
    ...names.map((n) => top(n)),
  ], "read");
  const body = { daily: daily.rows, ...Object.fromEntries(names.map((n, i) => [n, rest[i].rows])) };

  // Only the Dashboard asks for this: one total for the previous period, not every breakdown again
  if (url.searchParams.has("compare")) {
    const before = new Date(Date.now() - (days * 2 - 1) * 864e5).toISOString().slice(0, 10);
    const [prev, first, hourly] = await db.batch([
      { sql: `SELECT COUNT(*) AS visitors, COALESCE(SUM(is_return), 0) AS back FROM visits WHERE day >= ? AND day < ?`, args: [before, since] },
      "SELECT MIN(day) AS day FROM visits",
      { sql: `SELECT hour, COUNT(*) AS visitors, SUM(is_return) AS back FROM visits
              WHERE day = ? AND hour IS NOT NULL GROUP BY hour`, args: [new Date().toISOString().slice(0, 10)] },
    ], "read");
    body.prev = first.rows[0].day && first.rows[0].day <= before ? prev.rows[0] : null;
    body.hourly = hourly.rows;
  }
  seen.set(url.search, { at: Date.now(), body });
  return json(body);
}

async function handleAdmin(request, env, ctx, url) {
  if (request.method !== "GET" && request.headers.get("Origin") !== url.origin) return json({ error: "forbidden" }, 403);

  const res = await handleAdminInner(request, env, url);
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

  if (resource === "videos" && id === "bulk" && method === "POST") return bulkVideos(db, body);
  if (resource === "visitors" && method === "GET") return visitors(db, url);

  if (COLS[resource]) {
    if (method === "GET") {
      const rows = await q(`SELECT * FROM ${resource}`);
      return json(rows.map(resource === "videos" ? video : creator));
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

  return json({ error: "not found" }, 404);
}
