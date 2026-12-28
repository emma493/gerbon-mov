import { getDb } from "./db.js";

const json = (data, status = 200, headers = {}) =>
  Response.json(data, { status, headers: { "Cache-Control": "no-store", ...headers } });

// Built from videos.json at deploy time: no database reads
async function feed(env, url) {
  const file = await env.ASSETS.fetch(new URL("/feed.json", url.origin));
  if (!file.ok) return json({ error: "feed unavailable" }, 500);
  return new Response(file.body, {
    headers: { "Content-Type": "application/json", "Cache-Control": "public, max-age=120" },
  });
}

// Everything the admin App Installs page shows
async function installs(db, url) {
  const days = Math.min(Math.max(Number(url.searchParams.get("days")) || 30, 1), 365);
  const today = new Date().toISOString().slice(0, 10);
  const since = new Date(Date.now() - (days - 1) * 864e5).toISOString().slice(0, 10);
  const by = (col) => ({
    sql: `SELECT ${col} AS name, COUNT(*) AS n FROM installs WHERE day >= ? GROUP BY ${col} ORDER BY n DESC LIMIT 10`,
    args: [since],
  });
  const cols = ["os", "device", "browser", "country", "source"];
  const [totals, daily, visits, recent, ...groups] = await db.batch([
    { sql: `SELECT COUNT(*) AS total, COALESCE(SUM(day >= ?), 0) AS range, COALESCE(SUM(day = ?), 0) AS today FROM installs`, args: [since, today] },
    { sql: "SELECT day, COUNT(*) AS n FROM installs WHERE day >= ? GROUP BY day", args: [since] },
    { sql: "SELECT COUNT(*) AS n FROM visits WHERE day >= ?", args: [since] },
    "SELECT at, method, source, country, city, os, browser FROM installs ORDER BY at DESC LIMIT 20",
    ...cols.map(by),
  ], "read");
  return json({
    ...totals.rows[0], daily: daily.rows, visits: visits.rows[0].n, recent: recent.rows,
    ...Object.fromEntries(cols.map((c, i) => [c, groups[i].rows])),
  });
}

export async function handleApi(request, env, ctx, url) {
  const path = url.pathname;
  if (path.startsWith("/api/admin/")) return handleAdmin(request, env, ctx, url);
  if (path === "/api/feed" && request.method === "GET") return feed(env, url);
  // Old cached pages still call these. Answer OK and save nothing.
  if (["/api/view", "/api/like", "/api/user"].includes(path)) return json({ ok: true });
  return json({ error: "not found" }, 404);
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

  if (resource === "visitors" && method === "GET") return visitors(db, url);
  if (resource === "installs" && method === "GET") return installs(db, url);
  return json({ error: "not found" }, 404);
}
