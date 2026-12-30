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
// ?from=YYYY-MM-DD&to=YYYY-MM-DD, both included. Anything invalid falls back to today.
function dates(url) {
  const today = new Date().toISOString().slice(0, 10);
  const read = (key) => {
    const v = url.searchParams.get(key) || "";
    return /^\d{4}-\d{2}-\d{2}$/.test(v) && !Number.isNaN(Date.parse(v)) ? v : today;
  };
  const [since, until] = [read("from"), read("to")].sort();
  const length = (Date.parse(until) - Date.parse(since)) / 864e5 + 1;
  return { since, until, today, length };
}

// Everything the admin App Installs page shows
async function installs(db, url) {
  const { since, until, today } = dates(url);
  const by = (col) => ({
    sql: `SELECT ${col} AS name, COUNT(*) AS n FROM installs WHERE day >= ? AND day <= ? GROUP BY ${col} ORDER BY n DESC LIMIT 10`,
    args: [since, until],
  });
  const cols = ["os", "device", "browser", "country", "source"];
  const [totals, daily, visits, recent, ...groups] = await db.batch([
    { sql: `SELECT COUNT(*) AS total, COALESCE(SUM(day >= ? AND day <= ?), 0) AS range, COALESCE(SUM(day = ?), 0) AS today FROM installs`, args: [since, until, today] },
    { sql: "SELECT day, COUNT(*) AS n FROM installs WHERE day >= ? AND day <= ? GROUP BY day", args: [since, until] },
    { sql: "SELECT COUNT(*) AS n FROM visits WHERE day >= ? AND day <= ?", args: [since, until] },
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
  const { since, until, length } = dates(url);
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
    const extra = col === "cities" ? ", AVG(lat) AS lat, AVG(lon) AS lon"
      : col === "sources" ? ", MAX(referrer) AS host" : "";
    const limit = col === "countries" ? 250 : 20;
    return {
      sql: `SELECT ${colName} AS name, COUNT(*) AS n${extra} FROM visits WHERE day >= ? AND day <= ? GROUP BY ${colName} ORDER BY n DESC LIMIT ${limit}`,
      args: [since, until],
    };
  };
  const [daily, ...rest] = await db.batch([
    { sql: `SELECT day, COUNT(*) AS visitors, SUM(is_return) AS back FROM visits
            WHERE day >= ? AND day <= ? GROUP BY day ORDER BY day DESC`, args: [since, until] },
    ...names.map((n) => top(n)),
  ], "read");
  const body = { daily: daily.rows, ...Object.fromEntries(names.map((n, i) => [n, rest[i].rows])) };

  // Only the Dashboard asks for this: one total for the previous period, not every breakdown again
  if (url.searchParams.has("compare")) {
    const before = new Date(Date.parse(since) - length * 864e5).toISOString();
    const [prev, first, hourly] = await db.batch([
      { sql: `SELECT COUNT(*) AS visitors, COALESCE(SUM(is_return), 0) AS back FROM visits WHERE day >= ? AND day < ?`, args: [before, since] },
      "SELECT MIN(day) AS day FROM visits",
      { sql: `SELECT hour, COUNT(*) AS visitors, SUM(is_return) AS back FROM visits
              WHERE day = ? AND hour IS NOT NULL GROUP BY hour`, args: [since] },
    ], "read");
    body.prev = first.rows[0].day && first.rows[0].day <= before ? prev.rows[0] : null;
    body.hourly = since === until ? hourly.rows : [];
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
