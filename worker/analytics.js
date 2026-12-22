// Visitor analytics for Gerbon Movies.
//
//  - Daily counters in stats (day, metric, n). "Unique" is decided with marker docs.
//  - "Online now" is the presence table (one row per visitor, refreshed by pings).
//  - Raw IP addresses are never stored. Visitors are identified by a keyed hash (IP_SALT).
//  - Returning visitors need a first-party cookie (gm_vid: random ID + first day seen).
//    No cookie when the browser sends Do Not Track / Global Privacy Control, or ANALYTICS_COOKIE = "off".
//  - Country comes from Cloudflare (request.cf.country), never from the browser.

import { getDb } from "./db.js";

const COOKIE = "gm_vid";
const COOKIE_DAYS = 400;
const PAGES = ["home", "creator", "other"];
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

/* ---------- GET /api/country : used by js/features/telemetry.js (vid.js resolveCountry) ---------- */
export function handleCountry(request) {
  const code = /^[A-Z]{2}$/.test(request.cf?.country || "") ? request.cf.country : "";
  return new Response(JSON.stringify({ code }), {
    headers: { "Content-Type": "application/json", "Cache-Control": "no-store" },
  });
}

/* ---------- POST /api/hit : the page beacon ---------- */
const noContent = (headers) => new Response(null, { status: 204, headers });

export function handleHit(request, env, ctx, db, url) {
  if (env.ANALYTICS === "off" || request.method !== "POST") return noContent();
  // Only our own pages may report (cross-site posts are ignored)
  const origin = request.headers.get("Origin");
  if ((origin && origin !== url.origin) || request.headers.get("Sec-Fetch-Site") === "cross-site") return noContent();
  const ua = request.headers.get("User-Agent") || "";
  if (!ua || BOT.test(ua) || Number(request.headers.get("Content-Length") || 0) > 2000) return noContent();

  return (async () => {
    const b = await request.json().catch(() => null);
    if (!b || typeof b !== "object") return noContent();

    const day = dayOf();
    const kind = b.kind === "ping" ? "ping" : "view";
    const page = PAGES.includes(b.page) ? b.page : "other";
    const country = countryOf(request);
    const tp = Math.min(Math.max(Number(b.tp) || 0, 0), 20);
    const agent = parseUA(ua, tp);
    const city = String(request.cf?.city || "").slice(0, 40);

    // Visitor identity: a first-party cookie, unless the person opted out of tracking
    const cookiesOn = env.ANALYTICS_COOKIE !== "off" && b.dnt !== 1;
    const found = cookiesOn && (request.headers.get("Cookie") || "").match(new RegExp(`(?:^|;\\s*)${COOKIE}=(\\d{4}-\\d{2}-\\d{2})\\.([a-z0-9]{16})`));
    const firstDay = found && isDay(found[1]) && found[1] <= day ? found[1] : day;
    const rand = found ? found[2] : randomId(16);
    const returning = !!found && firstDay < day;
    const ip = request.headers.get("CF-Connecting-IP") || "";
    const identity = cookiesOn ? `v|${firstDay}.${rand}|${day}` : `ip|${ip}|${ua}|${day}`;

    ctx.waitUntil(record({
      env, day, kind, page, country, agent, returning, identity,
      pwa: b.pwa === 1, source: sourceOf({ ref: b.ref, utm: b.utm }, url.hostname), city,
    }).catch((e) => console.error("analytics:", e.message)));

    const headers = new Headers();
    if (cookiesOn) {
      headers.append("Set-Cookie", `${COOKIE}=${firstDay}.${rand}; Max-Age=${COOKIE_DAYS * 86400}; Path=/; Secure; HttpOnly; SameSite=Lax`);
    }
    return noContent(headers);
  })();
}

// Runs after the response has been sent
export async function record(c) {
  const { env, day } = c;
  const db = getDb(env);
  const vh = await hmac(env, c.identity);
  const at = (h) => new Date(Date.now() + h * 36e5).toISOString();

  // 1. Presence ("online now")
  await db.execute({
    sql: `INSERT INTO presence (id, seen, page, country, device) VALUES (?, ?, ?, ?, ?)
          ON CONFLICT(id) DO UPDATE SET seen=excluded.seen, page=excluded.page`,
    args: [vh, at(0), c.page, c.country, c.agent.device],
  });
  if (c.kind === "ping") return;

  // 2. One count per visitor per day, with the breakdowns (country, device, browser, OS, source)
  const add = (metric, onlyIfNew) => ({
    sql: `INSERT INTO stats (day, metric, n)
          SELECT ?, ?, 1 WHERE ${onlyIfNew ? "NOT EXISTS (SELECT 1 FROM markers WHERE id = ?)" : "true"}
          ON CONFLICT(day, metric) DO UPDATE SET n = n + 1`,
    args: onlyIfNew ? [day, metric, onlyIfNew] : [day, metric],
  });
  const mark = (id) => ({ sql: "INSERT OR IGNORE INTO markers (id, expireAt) VALUES (?, ?)", args: [id, at(48)] });

  const visitor = `v_${day}_${vh}`;
  const pageMarker = `p_${day}_${vh}_${c.page}`;
  const once = ["visitors", c.returning ? "returningVisitors" : "newVisitors", `countries.${c.country}`,
    `devices.${c.agent.device}`, `browsers.${c.agent.browser}`, `os.${c.agent.os}`, `sources.${c.source}`];
  if (c.pwa) once.push("pwaVisitors");
  if (c.city) once.push(`cities.${c.country}|${c.city}`);

  // Counters come before the markers, inside one transaction
  await db.batch([
    ...once.map((m) => add(m, visitor)), mark(visitor),
    add(`pageVisitors.${c.page}`, pageMarker), mark(pageMarker),
    add("pageviews"), add(`pages.${c.page}`),
    add(`hours.${new Date().toISOString().slice(11, 13)}`),
  ], "write");
}
