// Read-only reports for the admin, plus tracked links.
import { countryOf } from "./analytics.js";

const sinceDay = (url) => {
  const days = Math.max(1, Math.min(Number(url.searchParams.get("days")) || 30, 365));
  return new Date(Date.now() - (days - 1) * 864e5).toISOString().slice(0, 10);
};

// Turns stats rows (day, metric, n) into { daily: [...], totals: { countries: {GH: 4}, ... } }
export async function report(q, url) {
  const rows = await q("SELECT day, metric, n FROM stats WHERE day >= ? ORDER BY day", [sinceDay(url)]);
  const daily = {};
  const totals = {};
  for (const { day, metric, n } of rows) {
    const d = (daily[day] ||= { day });
    const dot = metric.indexOf(".");
    if (dot < 0) { d[metric] = n; continue; }
    const group = metric.slice(0, dot), name = metric.slice(dot + 1);
    const t = (totals[group] ||= {});
    t[name] = (t[name] || 0) + n;
    if (group === "countries") (d.countries ||= {})[name] = n;
  }
  return { daily: Object.values(daily), totals };
}

export async function countryDetail(q, url, code) {
  const since = sinceDay(url);
  const top = (column) => q(
    `SELECT ${column} AS name, COUNT(*) AS n FROM events
     WHERE event_type = 'video_view' AND country = ? AND timestamp >= ? GROUP BY ${column} ORDER BY n DESC LIMIT 10`,
    [code, since]);
  const [videos, referrers, cities] = await Promise.all([
    top("video_id"), top("referrer_host"),
    q(`SELECT substr(metric, ?) AS name, SUM(n) AS n FROM stats WHERE day >= ? AND substr(metric, 1, ?) = ?
       GROUP BY metric ORDER BY n DESC LIMIT 15`,
      [`cities.${code}|`.length + 1, since, `cities.${code}|`.length, `cities.${code}|`]),
  ]);
  return { videos, referrers, cities };
}

export const contentReport = (q, url) => q(
  `SELECT d.video_id AS id, v.caption, c.username AS creator, SUM(d.views) AS views, MAX(v.likes) AS likes
   FROM video_daily d LEFT JOIN videos v ON v.id = d.video_id LEFT JOIN creators c ON c.id = v.creatorId
   WHERE d.day >= ? GROUP BY d.video_id ORDER BY views DESC LIMIT 100`, [sinceDay(url)]);

// Of the people first seen on each day, how many were seen again 1+ and 7+ days later
export const retention = (q, url) => q(
  `SELECT substr(firstSeen,1,10) AS day, COUNT(*) AS users,
     SUM(julianday(substr(lastActive,1,10)) - julianday(substr(firstSeen,1,10)) >= 1) AS back1,
     SUM(julianday(substr(lastActive,1,10)) - julianday(substr(firstSeen,1,10)) >= 7) AS back7
   FROM users WHERE substr(firstSeen,1,10) >= ? GROUP BY 1 ORDER BY 1 DESC`, [sinceDay(url)]);

export async function live(q) {
  const since = new Date(Date.now() - 180e3).toISOString();
  return q("SELECT country, page, device, COUNT(*) AS n FROM presence WHERE seen >= ? GROUP BY country, page, device", [since]);
}

/* ---------- tracked links: /go/<slug> ---------- */
const SLUG = /^[a-z0-9_]{1,30}$/;
// Only paths on this site are allowed, so nobody can use your domain to redirect elsewhere
const safePath = (p) => typeof p === "string" && /^\/(?![\/\\])[A-Za-z0-9\-._~\/@%?=&]*$/.test(p) && p.length <= 200;

export async function links(q, url, method, slug, body) {
  if (method === "POST") {
    const path = body?.path || "/";
    if (!SLUG.test(body?.slug || "") || !safePath(path)) return null;
    await q("INSERT INTO links (slug, path) VALUES (?, ?) ON CONFLICT(slug) DO UPDATE SET path = excluded.path", [body.slug, path]);
    return { ok: true };
  }
  if (method === "DELETE") {
    await q("DELETE FROM links WHERE slug = ?", [slug]);
    return { ok: true };
  }
  const since = sinceDay(url);
  const rows = await q("SELECT slug, path, created_at FROM links ORDER BY created_at DESC");
  const clicks = await q("SELECT slug, country, SUM(n) AS n FROM link_clicks WHERE day >= ? GROUP BY slug, country", [since]);
  return rows.map((l) => ({ ...l, countries: Object.fromEntries(clicks.filter((c) => c.slug === l.slug).map((c) => [c.country, c.n])) }));
}

export async function follow(request, env, ctx, url, db) {
  const slug = url.pathname.slice(4).replace(/\/$/, "");
  const found = SLUG.test(slug) ? (await db.execute({ sql: "SELECT path FROM links WHERE slug = ?", args: [slug] })).rows[0] : null;
  const target = new URL(found?.path || "/", url.origin);
  if (found) {
    target.searchParams.set("utm_source", slug);
    const ua = request.headers.get("User-Agent") || "";
    // Link preview robots are not counted as clicks
    if (request.method === "GET" && ua && !/bot|crawl|spider|preview|facebookexternalhit|whatsapp\/|curl|wget|headless/i.test(ua)) {
      ctx.waitUntil(db.execute({
        sql: `INSERT INTO link_clicks (day, slug, country, n) VALUES (?, ?, ?, 1)
              ON CONFLICT(day, slug, country) DO UPDATE SET n = n + 1`,
        args: [new Date().toISOString().slice(0, 10), slug, countryOf(request)],
      }).catch((e) => console.error("link:", e.message)));
    }
  }
  return new Response(null, { status: 302, headers: { Location: target.href, "Cache-Control": "no-store" } });
}
