# fix.md: visitor-only analytics

One database write per visitor per day. No users, online status, watch time, pings, views, likes or tracked links. No login is added.

These changes were tested on a copy of your project: 1,000 visitors plus 100 repeat visits gave 1,000 rows, and the admin built successfully.

Back up the project folder first. Do the steps in order. Run commands from the project root.

## 1. Delete these files

```
worker/cron.js
worker/reports.js
js/features/discover.js
js/features/trending.js
js/pages/discover-page.js
js/pages/trending-page.js
admin/src/pages/DashboardPage.tsx
admin/src/pages/UsersPage.tsx
admin/src/pages/AnalyticsPage.tsx
admin/src/pages/reports/          (whole folder)
admin/src/components/VisitorInsights.tsx
admin/src/lib/visitorStats.ts
```

## 2. New files

### `db/migrations/900_visits.sql`

```sql
-- One row per visitor per day. WITHOUT ROWID and no extra indexes: one visitor = one write.
CREATE TABLE IF NOT EXISTS visits (
  day TEXT NOT NULL,
  vid TEXT NOT NULL,
  is_return INTEGER NOT NULL DEFAULT 0,
  country TEXT, city TEXT, source TEXT, referrer TEXT,
  device TEXT, browser TEXT, os TEXT,
  PRIMARY KEY (day, vid)
) WITHOUT ROWID;
```

### `admin/src/pages/VisitorsPage.tsx`

```tsx
import { useEffect, useState } from 'react';
import { api } from '../lib/api';
import { Flag, countryName } from '../components/Flag';

type Row = { name: string; n: number };
type Report = {
  daily: { day: string; visitors: number; back: number }[];
  countries: Row[]; cities: Row[]; referrers: Row[]; sources: Row[];
  devices: Row[]; browsers: Row[]; os: Row[];
};

const card = 'rounded-[14px] bg-[#1E1F27] p-4';

function List({ title, rows, country }: { title: string; rows: Row[]; country?: boolean }) {
  return (
    <div className={card}>
      <h2 className="text-white font-bold mb-2">{title}</h2>
      {rows.map((r) => (
        <div key={r.name} className="flex justify-between gap-3 py-1 text-[13px] text-[#C9CACF]">
          <span className="truncate inline-flex items-center gap-2">
            {country && <Flag code={r.name} />}
            {country ? countryName(r.name) : r.name || 'None'}
          </span>
          <span className="tabular-nums">{r.n.toLocaleString()}</span>
        </div>
      ))}
    </div>
  );
}

export default function VisitorsPage() {
  const [days, setDays] = useState(30);
  const [data, setData] = useState<Report | null>(null);
  const [error, setError] = useState('');

  useEffect(() => {
    let alive = true;
    setData(null);
    setError('');
    api<Report>(`visitors?days=${days}`)
      .then((d) => alive && setData(d))
      .catch((e) => alive && setError(e.message));
    return () => { alive = false; };
  }, [days]);

  const total = data?.daily.reduce((s, d) => s + d.visitors, 0) ?? 0;
  const returning = data?.daily.reduce((s, d) => s + d.back, 0) ?? 0;

  return (
    <div className="space-y-4">
      <div className="flex justify-between items-center">
        <h1 className="text-white text-[22px] font-extrabold">Visitors</h1>
        <select value={days} onChange={(e) => setDays(Number(e.target.value))}
          className="bg-[#1E1F27] text-white rounded-lg px-3 py-2 text-[13px]">
          <option value={1}>Today</option>
          <option value={7}>Last 7 days</option>
          <option value={30}>Last 30 days</option>
          <option value={90}>Last 90 days</option>
        </select>
      </div>
      {error && <p className="text-[#FF2B55]">Could not load: {error}</p>}
      {!data && !error && <p className="text-[#8A8B91]">Loading…</p>}
      {data && (
        <>
          <div className="grid grid-cols-3 gap-3">
            {[['Total', total], ['New', total - returning], ['Returning', returning]].map(([label, n]) => (
              <div key={label} className={card}>
                <div className="text-[#8A8B91] text-[12px]">{label}</div>
                <div className="text-white text-[26px] font-black">{n.toLocaleString()}</div>
              </div>
            ))}
          </div>
          <div className="grid gap-3 md:grid-cols-2">
            <List title="Per day" rows={data.daily.map((d) => ({ name: d.day, n: d.visitors }))} />
            <List title="Countries" rows={data.countries} country />
            <List title="Cities" rows={data.cities} />
            <List title="Referrers" rows={data.referrers} />
            <List title="Sources" rows={data.sources} />
            <List title="Devices" rows={data.devices} />
            <List title="Browsers" rows={data.browsers} />
            <List title="Operating systems" rows={data.os} />
          </div>
        </>
      )}
    </div>
  );
}
```

## 3. Replace the whole file

### `worker.js`

```js
import { handleCountry, handleHit } from "./worker/analytics.js";
import { handleApi } from "./worker/api.js";

export default {
  async fetch(request, env, ctx) {
    const url = new URL(request.url);
    if (url.pathname.startsWith("/api/")) {
      try {
        if (url.pathname === "/api/country") return handleCountry(request);
        if (url.pathname === "/api/hit") {
          if (!env.TURSO_AUTH_TOKEN || !env.IP_SALT) return new Response(null, { status: 204 });
          return await handleHit(request, env, ctx, url);
        }
        return await handleApi(request, env, ctx, url);
      } catch (e) {
        console.error("api:", request.method, url.pathname, e.stack || e.message);
        return Response.json({ error: "server error" }, { status: 500, headers: { "Cache-Control": "no-store" } });
      }
    }
    const res = await env.ASSETS.fetch(request);
    if (res.status !== 404) return res;
    if (url.pathname !== "/vidadmins" && !url.pathname.startsWith("/vidadmins/")) return res;
    if (/\.[a-z0-9]+$/i.test(url.pathname)) return res;
    url.pathname = "/vidadmins/";
    return env.ASSETS.fetch(new Request(url.toString(), request));
  },
};
```

### `worker/analytics.js`

```js
// Visitor analytics: one row per visitor per day in the visits table. Nothing else is written.
// Raw IP addresses are never stored.

import { getDb } from "./db.js";

const COOKIE = "gm_vid";
const COOKIE_DAYS = 400;
const BOT = /bot|crawl|spider|preview|curl|wget|headless|lighthouse|pingdom|uptime|monitor|slurp/i;

const encoder = new TextEncoder();
let hmacKey = null;
async function hmac(env, text) {
  hmacKey ||= await crypto.subtle.importKey("raw", encoder.encode(env.IP_SALT),
    { name: "HMAC", hash: "SHA-256" }, false, ["sign"]);
  const sig = new Uint8Array(await crypto.subtle.sign("HMAC", hmacKey, encoder.encode(text)));
  return [...sig.slice(0, 12)].map((b) => b.toString(16).padStart(2, "0")).join("");
}
const dayOf = (d = new Date()) => d.toISOString().slice(0, 10);
const randomId = (len = 16) => {
  const a = new Uint8Array(len);
  crypto.getRandomValues(a);
  return [...a].map((b) => "abcdefghijklmnopqrstuvwxyz0123456789"[b % 36]).join("");
};
const isDay = (s) => typeof s === "string" && /^\d{4}-\d{2}-\d{2}$/.test(s);

// Safe identifier fragment: a-z, 0-9, underscore, never starting with a digit
const key = (s, max = 32) => {
  let k = String(s ?? "").toLowerCase().replace(/[^a-z0-9]+/g, "_").replace(/^_+|_+$/g, "").slice(0, max);
  if (/^[0-9]/.test(k)) k = "x" + k;
  return k;
};

export const countryOf = (request) =>
  /^[A-Z]{2}$/.test(request.cf?.country || "") ? request.cf.country : "ZZ";

/* ---------- device, browser, OS ---------- */
export function parseUA(ua = "", touchPoints = 0) {
  const os =
    /Windows Phone/i.test(ua) ? "windows"
    : /Android/i.test(ua) ? "android"
    : /iPhone|iPad|iPod/i.test(ua) ? "ios"
    : /Macintosh|Mac OS X/i.test(ua) ? (touchPoints > 1 ? "ios" : "macos")   // iPadOS pretends to be a Mac
    : /CrOS/i.test(ua) ? "chromeos"
    : /Windows/i.test(ua) ? "windows"
    : /Linux|X11/i.test(ua) ? "linux" : "other";
  const tablet = /iPad|Tablet|PlayBook|Kindle|Silk/i.test(ua)
    || (/Android/i.test(ua) && !/Mobile/i.test(ua))
    || (/Macintosh/i.test(ua) && touchPoints > 1);
  const phone = /Mobi|iPhone|iPod|Windows Phone|Opera Mini/i.test(ua) || os === "android";
  const device = tablet ? "tablet" : phone ? "mobile" : "desktop";
  const browser =
    /FBAN|FBAV|FB_IAB/i.test(ua) ? "facebook_app"
    : /Instagram/i.test(ua) ? "instagram_app"
    : /TikTok|musical_ly|BytedanceWebview/i.test(ua) ? "tiktok_app"
    : /; wv\)/i.test(ua) ? "webview"
    : /Edg(e|A|iOS)?\//.test(ua) ? "edge"
    : /OPR\/|OPT\/|Opera/i.test(ua) ? "opera"
    : /SamsungBrowser/i.test(ua) ? "samsung"
    : /UCBrowser/i.test(ua) ? "uc"
    : /Firefox|FxiOS/i.test(ua) ? "firefox"
    : /Chrome|CriOS|Chromium/i.test(ua) ? "chrome"
    : /Safari/i.test(ua) ? "safari" : "other";
  return { device, browser, os };
}

/* ---------- where the visitor came from ---------- */
const SOURCES = [
  [/(^|\.)google\./, "google"], [/(^|\.)bing\.com$/, "bing"], [/(^|\.)duckduckgo\.com$/, "duckduckgo"],
  [/(^|\.)yahoo\./, "yahoo"],
  [/(^|\.)(facebook\.com|fb\.com|fb\.me)$/, "facebook"], [/(^|\.)instagram\.com$/, "instagram"],
  [/(^|\.)(twitter\.com|t\.co|x\.com)$/, "x"], [/(^|\.)(youtube\.com|youtu\.be)$/, "youtube"],
  [/(^|\.)tiktok\.com$/, "tiktok"], [/(^|\.)(whatsapp\.com|wa\.me)$/, "whatsapp"],
  [/(^|\.)(t\.me|telegram\.org)$/, "telegram"], [/(^|\.)reddit\.com$/, "reddit"],
  [/(^|\.)linkedin\.com$/, "linkedin"],
];
export function sourceOf({ ref, utm }, ownHost) {
  if (utm) { const k = key(utm, 24); if (k) return k; }
  let url;
  try { url = new URL(String(ref || "").slice(0, 300)); } catch { return "direct"; }
  if (url.protocol !== "https:" && url.protocol !== "http:") return "app";
  const host = url.hostname.replace(/^www\./, "");
  if (!host || host === String(ownHost).replace(/^www\./, "")) return "direct";
  for (const [re, name] of SOURCES) if (re.test(host)) return name;
  return key(host, 40) || "other";
}

/* ---------- GET /api/country ---------- */
export function handleCountry(request) {
  const code = /^[A-Z]{2}$/.test(request.cf?.country || "") ? request.cf.country : "";
  return Response.json({ code }, { headers: { "Cache-Control": "no-store" } });
}

/* ---------- POST /api/hit ---------- */
const noContent = (headers) => new Response(null, { status: 204, headers });
const hostOf = (ref) => {
  try { return new URL(ref).hostname.replace(/^www\./, "").slice(0, 80); } catch { return ""; }
};

export async function handleHit(request, env, ctx, url) {
  if (env.ANALYTICS === "off" || request.method !== "POST") return noContent();
  const origin = request.headers.get("Origin");
  if ((origin && origin !== url.origin) || request.headers.get("Sec-Fetch-Site") === "cross-site") return noContent();
  const ua = request.headers.get("User-Agent") || "";
  if (!ua || BOT.test(ua) || Number(request.headers.get("Content-Length") || 0) > 2000) return noContent();
  const b = await request.json().catch(() => null);
  // Old cached pages still send pings: ignore them
  if (!b || typeof b !== "object" || b.kind === "ping") return noContent();

  const day = dayOf();
  const cookiesOn = env.ANALYTICS_COOKIE !== "off" && b.dnt !== 1;
  const found = cookiesOn && (request.headers.get("Cookie") || "")
    .match(new RegExp(`(?:^|;\\s*)${COOKIE}=(\\d{4}-\\d{2}-\\d{2})\\.([a-z0-9]{16})`));
  const firstDay = found && isDay(found[1]) && found[1] <= day ? found[1] : day;
  const rand = found ? found[2] : randomId(16);
  const identity = cookiesOn ? `v|${firstDay}.${rand}|${day}`
    : `ip|${request.headers.get("CF-Connecting-IP") || ""}|${ua}|${day}`;
  const agent = parseUA(ua, Math.min(Math.max(Number(b.tp) || 0, 0), 20));
  const host = hostOf(b.ref);
  const own = url.hostname.replace(/^www\./, "");

  const save = async () => getDb(env).execute({
    // A repeat visit on the same day is ignored, so it writes nothing
    sql: `INSERT OR IGNORE INTO visits (day, vid, is_return, country, city, source, referrer, device, browser, os)
          VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
    args: [day, await hmac(env, identity), Number(!!found && firstDay < day), countryOf(request),
      String(request.cf?.city || "").slice(0, 40), sourceOf({ ref: b.ref, utm: b.utm }, url.hostname),
      host === own ? "" : host, agent.device, agent.browser, agent.os],
  });
  ctx.waitUntil(save().catch((e) => console.error("analytics:", e.message)));

  const headers = new Headers();
  if (cookiesOn) {
    headers.append("Set-Cookie", `${COOKIE}=${firstDay}.${rand}; Max-Age=${COOKIE_DAYS * 86400}; Path=/; Secure; HttpOnly; SameSite=Lax`);
  }
  return noContent(headers);
}
```

### `worker/api.js`

```js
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

// Everything the admin Visitors page shows
async function visitors(db, url) {
  const days = Math.max(1, Math.min(Number(url.searchParams.get("days")) || 30, 365));
  const since = new Date(Date.now() - (days - 1) * 864e5).toISOString().slice(0, 10);
  const top = (col) => ({
    sql: `SELECT ${col} AS name, COUNT(*) AS n FROM visits WHERE day >= ? GROUP BY ${col} ORDER BY n DESC LIMIT 20`,
    args: [since],
  });
  const names = ["countries", "cities", "referrers", "sources", "devices", "browsers", "os"];
  const [daily, ...rest] = await db.batch([
    { sql: `SELECT day, COUNT(*) AS visitors, SUM(is_return) AS back FROM visits
            WHERE day >= ? GROUP BY day ORDER BY day DESC`, args: [since] },
    ...["country", "city", "referrer", "source", "device", "browser", "os"].map(top),
  ], "read");
  return json({ daily: daily.rows, ...Object.fromEntries(names.map((n, i) => [n, rest[i].rows])) });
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
```

### `visit.js`

```js
// Gerbon Movies visit beacon. First-party only: it talks to /api/hit on this site and loads nothing else.
// It sends once per page load: where you came from. No IP address,
// no name, no email. Honors Do Not Track / Global Privacy Control.
// To exclude your own visits on a device, run once in that browser's console:
//   localStorage.setItem("gm_no_track", "1")
(function () {
  "use strict";
  try { if (localStorage.getItem("gm_no_track") === "1") return; } catch (e) {}

  var params = new URLSearchParams(location.search);
  var dnt = navigator.doNotTrack === "1" || window.doNotTrack === "1" || navigator.globalPrivacyControl === true;

  try {
    fetch("/api/hit", {
      method: "POST", keepalive: true, credentials: "same-origin",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        tp: navigator.maxTouchPoints || 0, dnt: dnt ? 1 : 0,
        ref: document.referrer || "", utm: params.get("utm_source") || "",
      }),
    }).catch(function () {});
  } catch (e) { /* analytics must never break a page */ }
})();
```

### `tracking.js`

```js
// Video view tracking is turned off. These empty functions keep existing callers working.
window.trackVideoView = function () {};
window.trackPromoEvent = function () {};
```

### `js/features/telemetry.js`

```js
// Presence, watch time, save and download tracking are turned off.
// The empty functions stay because player.js, share.js and main.js import them.
export function init() {}
export function getTelemetryUid() { return null; }
export function refreshTelemetry() {}
export function countSave() {}
export function countDownload() {}
export function noteWatch() {}
export function noteComplete() {}
```

### `admin/src/nav.ts`

```ts
import { ChartNoAxesColumn, UploadCloud, Users, Clapperboard } from 'lucide-react';

export const NAV = [
  { title: 'Menu', items: [
    { to: '/', label: 'Visitors', icon: ChartNoAxesColumn },
    { to: '/creators', label: 'Creators', icon: Users },
    { to: '/videos', label: 'Videos', icon: Clapperboard },
    { to: '/upload', label: 'Upload', icon: UploadCloud },
  ] },
];
```

### `admin/src/App.tsx`

```tsx
/**
 * Shortxx Admin — Beta rebuild.
 *
 * CORE LOGIC KEPT (do not delete):
 * - src/lib/firebase.ts — Firestore CRUD + subscriptions
 * - src/lib/creators.ts — creators collection + avatar Storage upload
 * - src/lib/videoUtils.ts — extractLinksFromString, verifyVideoLink
 * - src/lib/utils.ts — formatters, date-range helpers
 * - src/types.ts — VideoDocument, CreatorDocument, TelemetryEvent, Analytics
 * - firebase-applet-config.json, firestore.rules, storage.rules,
 *   functions/src/transcodeVideo.js pipeline
 *
 * Beta palette (uniform, from shortxx.live side menu):
 * app #0F1014 · sidebar #16171D · surface #1E1F27 · accent #FF2B55
 */

import { Suspense, lazy } from 'react';
import { BrowserRouter, Route, Routes, Navigate } from 'react-router-dom';
import MobileNav from './components/MobileNav';
import './mobile.css';
import Sidebar from './components/Sidebar';

// Lazy routes — app shell renders without waiting for page bundles.
const VisitorsPage = lazy(() => import('./pages/VisitorsPage'));
const CreatorsPage = lazy(() => import('./pages/CreatorsPage'));
const VideosPage = lazy(() => import('./pages/VideosPage'));
const UploadPage = lazy(() => import('./pages/UploadPage'));

function PageFallback() {
  return (
    <div className="rounded-[14px] min-h-[240px] animate-pulse" style={{ background: '#1E1F27' }} />
  );
}


export default function App() {
  return (
    <BrowserRouter basename={import.meta.env.BASE_URL.replace(/\/$/, '')}>
      <div className="min-h-screen flex" style={{ background: '#0F1014' }}>
        <Sidebar />
        <div className="flex-1 min-w-0">
          <MobileNav />
          <main className="p-4 sm:p-6 lg:p-8 max-w-6xl mx-auto w-full">
            <Suspense fallback={<PageFallback />}>
              <Routes>
                <Route path="/" element={<VisitorsPage />} />
                <Route path="/creators" element={<CreatorsPage />} />
                <Route path="/videos" element={<VideosPage />} />
                <Route path="/upload" element={<UploadPage />} />
                <Route path="*" element={<Navigate to="/" replace />} />
              </Routes>
            </Suspense>
          </main>
        </div>
      </div>
    </BrowserRouter>
  );
}
```

### `test/local.mjs`

```js
// Runs the Worker against a throwaway local database: node test/local.mjs
import { createClient } from "@libsql/client";
import { execSync } from "node:child_process";
import { rmSync, cpSync, readFileSync, writeFileSync, mkdirSync } from "node:fs";
import assert from "node:assert/strict";

rmSync(".localtest", { recursive: true, force: true });
mkdirSync(".localtest");
cpSync("worker", ".localtest/worker", { recursive: true });
cpSync("worker.js", ".localtest/worker.js");
writeFileSync(".localtest/package.json", '{"type":"module"}');
writeFileSync(".localtest/worker/db.js", `import { createClient } from "@libsql/client";
let c; export const getDb = () => (c ||= createClient({ url: "file:.localtest/t.db" }));
export const now = () => new Date().toISOString();`);
for (let i = 0; i < 2; i++) execSync("node scripts/migrate.mjs",
  { env: { ...process.env, TURSO_DATABASE_URL: "file:.localtest/t.db" }, stdio: "pipe" });

const store = new Map();
globalThis.caches = { default: {
  match: async (r) => store.get(r.url)?.clone(),
  put: async (r, v) => void store.set(r.url, v),
  delete: async (r) => store.delete(r.url),
} };
const { default: worker } = await import("../.localtest/worker.js");
const env = { TURSO_AUTH_TOKEN: "x", IP_SALT: "x" };
const waits = [];
const ctx = { waitUntil: (p) => waits.push(p) };
async function call(path, body, e = env, method) {
  const req = new Request("https://site" + path, body === undefined ? { method: method || "GET", headers: { Origin: "https://site" } } :
    { method: method || "POST", headers: { Origin: "https://site" }, body: JSON.stringify(body) });
  const res = await worker.fetch(req, e, ctx);
  await Promise.all(waits.splice(0));
  return { status: res.status, data: await res.json().catch(() => null) };
}

const bulk = await call("/api/admin/videos/bulk", { items: [{ id: "a", direct_url: "https://x/a.mp4" }, { id: "bad" }] });
assert.deepEqual(bulk.data, { saved: 1, skipped: 1 });
assert.equal((await call("/api/feed")).data.videos.length, 1);
// 1000 visitors = 1000 rows, and repeat visits add none
const hit = (n) => worker.fetch(new Request("https://site/api/hit", { method: "POST",
  headers: { Origin: "https://site", "User-Agent": "Mozilla/5.0 (Android) Mobile Chrome/1", "CF-Connecting-IP": `ip${n}` },
  body: JSON.stringify({ dnt: 1, ref: "https://www.google.com/" }) }), env, ctx);
for (let i = 0; i < 1000; i++) await hit(i);
for (let i = 0; i < 100; i++) await hit(i);
await Promise.all(waits.splice(0));
const r = (await call("/api/admin/visitors?days=7")).data;
assert.equal(r.daily[0].visitors, 1000);
assert.equal(r.sources[0].name, "google");
assert.equal(r.referrers[0].name, "google.com");
for (const p of ["/api/view", "/api/like", "/api/user"]) assert.equal((await call(p, {})).status, 200);
for (const p of ["videos", "creators", "kv/site_config/og_preview"]) assert.equal((await call("/api/admin/" + p)).status, 200);
console.log("all tests passed");
```

### `test/smoke.sh`

```bash
#!/usr/bin/env bash
# Usage: bash test/smoke.sh https://gerbonmovies.site
BASE="${1:?give the site address}"; fail=0
check() { # name, expected status pattern, curl args...
  local name="$1" want="$2"; shift 2
  local got; got=$(curl -s -o /dev/null -w '%{http_code}' "$@")
  if [[ "$got" =~ ^($want)$ ]]; then echo "ok   $name ($got)"; else echo "FAIL $name: got $got, want $want"; fail=1; fi
}
check "feed"              200         "$BASE/api/feed"
for p in videos creators visitors; do
  check "admin $p"        200         "$BASE/api/admin/$p"
done
for p in "" vidadmins vidadmins/creators vidadmins/videos vidadmins/upload; do
  check "page /$p"        200         "$BASE/$p"
done
check "secrets not served" 404        "$BASE/Turso/turso.txt"
check "cross-site blocked" 404        -X POST "$BASE/api/like" -H 'Origin: https://example.com' -d '{}'
exit $fail
```

## 4. Small edits

### `wrangler.toml`

Delete the `EVENT_RETENTION_DAYS = "90"` line, and change the cron line to an empty list. Keep the empty list, so the old daily job is removed on deploy.

```toml
[triggers]
crons = []
```

### `js/features/likes.js`

The heart still works and is remembered on the visitor's device.

Delete this import line:

```js
import { formatCount, persistLike } from "../../vid.js";
```

Delete this line:

```js
  const likeCountEl = document.querySelector(".like-count");
```

Inside `toggleLike`, delete these lines:

```js
    if (store.current) {
      store.current.likes = Math.max(0, (store.current.likes || 0) + (liked ? 1 : -1));
    }
    if (likeCountEl) likeCountEl.textContent = formatCount(store.current ? store.current.likes : 0);
```

and this one:

```js
    persistLike(store.videoId, liked);
```

### `index.html`

Delete the number under the heart:

```html
<span class="like-count text-[11px] text-white font-bold text-video-shadow tabular-nums">0</span>
```

### `admin/src/components/MobileNav.tsx`

Replace the `TABS` list. The admin will crash if `/live` stays in it.

```ts
const TABS = ['/', '/creators', '/videos', '/upload'].map((to) => ALL.find((i) => i.to === to)!);
```

### `admin/src/pages/VideosPage.tsx`

Delete the views and likes block:

```tsx
      <div className="flex items-center gap-4 text-[#8A8B91] text-[12px]">
        <span className="flex items-center gap-1">
          <Eye size={13} /> {(v.views ?? 0).toLocaleString()}
        </span>
        <span className="flex items-center gap-1">
          <Heart size={13} /> {(v.likes ?? 0).toLocaleString()}
        </span>
      </div>
```

Then remove `Eye` and `Heart` from the `lucide-react` import.

## 5. Test, migrate, deploy

```bash
npm install
node test/local.mjs        # should print: all tests passed
npm run build
npm run migrate            # creates the visits table in Turso (uses .dev.vars)
npx wrangler deploy
bash test/smoke.sh https://gerbonmovies.site
```

Run the migration before deploying, or visitors will be missed until the table exists.

## 6. Check it worked

1. Open your site once, then open `/vidadmins`. The Visitors page should show your visit. If you earlier set `gm_no_track` in your browser, use another device.
2. Reload the site a few times. The total should stay the same.
3. After a day, check the Rows Written graph in Turso. The 30-day total will still include old usage.

## Good to know

- Days are in UTC, which matches Ghana time.
- "Total" adds up each day's visitors, so one person on two days counts twice.
- Old data stays in the database but is not shown. Tracked `/go/...` links will stop working.
- Visitor rows are never deleted automatically, because deletes count as writes.
- Adding, editing or deleting videos and creators in the admin still writes to the database.
