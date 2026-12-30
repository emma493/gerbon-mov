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
  await saveFinishedDays(db, today);
  const by = (col) => ({
    sql: `SELECT ${col} AS name, COUNT(*) AS n FROM installs WHERE day >= ? AND day <= ? GROUP BY ${col} ORDER BY n DESC LIMIT 10`,
    args: [since, until],
  });
  const cols = ["os", "device", "browser", "country", "source"];
  const [totals, daily, visits, recent, hourly, ...groups] = await db.batch([
    { sql: `SELECT COUNT(*) AS total, COALESCE(SUM(day >= ? AND day <= ?), 0) AS range, COALESCE(SUM(day = ?), 0) AS today FROM installs`, args: [since, until, today] },
    { sql: "SELECT day, COUNT(*) AS n FROM installs WHERE day >= ? AND day <= ? GROUP BY day", args: [since, until] },
    { sql: `SELECT COALESCE(SUM(visitors), 0) AS n FROM ${DAYS}`, args: [since, until, today, since <= today && until >= today ? today : ""] },
    "SELECT at, method, source, country, city, os, browser FROM installs ORDER BY at DESC LIMIT 20",
    { sql: "SELECT CAST(substr(at, 12, 2) AS INTEGER) AS hour, COUNT(*) AS n FROM installs WHERE day = ? GROUP BY hour", args: [since === until ? since : ""] },
    ...cols.map(by),
  ], "read");
  return json({
    ...totals.rows[0], daily: daily.rows, hourly: hourly.rows, visits: visits.rows[0].n, recent: recent.rows,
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

// Everything the admin Visitors and report pages show.
// Finished days come from saved totals; only today is counted live.
const COLS = { countries: "country", cities: "city", sources: "source", devices: "device", browsers: "browser", os: "os" };

async function saveFinishedDays(db, today) {
  const last = (await db.execute("SELECT MAX(day) AS day FROM daily_totals")).rows[0].day || "";
  const yesterday = new Date(Date.parse(today) - 864e5).toISOString().slice(0, 10);
  if (last >= yesterday) return;
  const args = [last, today];
  await db.batch([
    ...Object.entries(COLS).map(([kind, col]) => ({
      sql: `INSERT OR IGNORE INTO daily_breakdown (kind, day, name, n, host, lat, lon)
            SELECT '${kind}', day, COALESCE(${col}, ''), COUNT(*), MAX(referrer), AVG(lat), AVG(lon)
            FROM visits WHERE day > ? AND day < ? GROUP BY day, COALESCE(${col}, '')`,
      args,
    })),
    { sql: `INSERT OR IGNORE INTO daily_totals (day, visitors, back)
            SELECT day, COUNT(*), COALESCE(SUM(is_return), 0) FROM visits WHERE day > ? AND day < ? GROUP BY day`, args },
  ], "write");
}

// Saved days plus today. Takes four arguments: since, until, today, today.
const DAYS = `(SELECT day, visitors, back FROM daily_totals WHERE day >= ? AND day <= ? AND day < ?
  UNION ALL SELECT day, COUNT(*), COALESCE(SUM(is_return), 0) FROM visits WHERE day = ? GROUP BY day)`;

async function visitors(db, url) {
  const hit = seen.get(url.search);
  if (hit && Date.now() - hit.at < 60_000) return json(hit.body);
  const { since, until, today, length } = dates(url);
  await saveFinishedDays(db, today);
  // "" matches no day, so today is left out when the range does not include it
  const days = (from, to) => [from, to, today, from <= today && to >= today ? today : ""];

  const queries = [{ sql: `SELECT day, visitors, back FROM ${DAYS} ORDER BY day DESC`, args: days(since, until) }];
  const field = url.searchParams.get("field");
  if (Object.hasOwn(COLS, field)) {
    const col = COLS[field];
    queries.push({
      sql: `SELECT name, SUM(n) AS n, MAX(host) AS host, AVG(lat) AS lat, AVG(lon) AS lon FROM (
              SELECT name, n, host, lat, lon FROM daily_breakdown WHERE kind = ? AND day >= ? AND day <= ? AND day < ?
              UNION ALL SELECT COALESCE(${col}, ''), COUNT(*), MAX(referrer), AVG(lat), AVG(lon)
              FROM visits WHERE day = ? GROUP BY COALESCE(${col}, '')
            ) GROUP BY name ORDER BY n DESC LIMIT ${field === "countries" ? 250 : 20}`,
      args: [field, ...days(since, until)],
    });
  }

  // Only the Dashboard asks for this: all time, the previous period and the hours of a single day
  const compare = url.searchParams.has("compare");
  if (compare) {
    const before = new Date(Date.parse(since) - length * 864e5).toISOString().slice(0, 10);
    const end = new Date(Date.parse(since) - 864e5).toISOString().slice(0, 10);
    queries.push(
      { sql: `SELECT COALESCE(SUM(visitors), 0) AS visitors, COALESCE(SUM(back), 0) AS back FROM ${DAYS}`, args: days(before, end) },
      { sql: `SELECT COALESCE(SUM(visitors), 0) AS visitors, MIN(day) AS first FROM ${DAYS}`, args: days("", today) },
      { sql: `SELECT hour, COUNT(*) AS visitors, SUM(is_return) AS back FROM visits
              WHERE day = ? AND hour IS NOT NULL GROUP BY hour`, args: [since === until ? since : ""] },
    );
  }

  const results = await db.batch(queries, "read");
  const body = { daily: results[0].rows };
  if (queries.length > (compare ? 4 : 1)) body[field] = results[1].rows;
  if (compare) {
    const [prev, all, hourly] = results.slice(-3);
    const first = all.rows[0].first;
    body.allTime = all.rows[0].visitors;
    body.prev = first && first <= new Date(Date.parse(since) - length * 864e5).toISOString().slice(0, 10) ? prev.rows[0] : null;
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
