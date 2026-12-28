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

// City-level position, rounded to about 11 km
const coord = (v) => (v && Number.isFinite(Number(v)) ? Math.round(Number(v) * 10) / 10 : null);

/* ---------- POST /api/install ---------- */
export async function handleInstall(request, env, url) {
  const done = (status = 204) => new Response(null, { status });
  const origin = request.headers.get("Origin");
  const ua = request.headers.get("User-Agent") || "";
  if (env.ANALYTICS === "off" || request.method !== "POST" || origin !== url.origin || !ua || BOT.test(ua)) return done(403);
  const ip = request.headers.get("CF-Connecting-IP") || "";
  if (env.LIMITER && !(await env.LIMITER.limit({ key: "install:" + ip })).success) return done(429);
  const b = await request.json().catch(() => null);
  if (!b || !/^[a-z0-9]{16,40}$/.test(b.id || "")) return done(400);

  const agent = parseUA(ua, Math.min(Math.max(Number(b.tp) || 0, 0), 20));
  const at = new Date();
  await getDb(env).execute({
    // The same browser is only ever counted once
    sql: `INSERT OR IGNORE INTO installs (id, day, at, method, source, country, city, device, browser, os)
          VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
    args: [b.id, dayOf(at), at.toISOString(), key(b.method), key(b.source), countryOf(request),
      String(request.cf?.city || "").slice(0, 40), agent.device, agent.browser, agent.os],
  });
  return done();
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
    sql: `INSERT OR IGNORE INTO visits (day, vid, is_return, country, city, source, referrer, device, browser, os, hour, lat, lon)
          VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
    args: [day, await hmac(env, identity), Number(!!found && firstDay < day), countryOf(request),
      String(request.cf?.city || "").slice(0, 40), sourceOf({ ref: b.ref, utm: b.utm }, url.hostname),
      host === own ? "" : host, agent.device, agent.browser, agent.os,
      new Date().getUTCHours(), coord(request.cf?.latitude), coord(request.cf?.longitude)],
  });
  ctx.waitUntil(save().catch((e) => console.error("analytics:", e.message)));

  const headers = new Headers();
  if (cookiesOn) {
    headers.append("Set-Cookie", `${COOKIE}=${firstDay}.${rand}; Max-Age=${COOKIE_DAYS * 86400}; Path=/; Secure; HttpOnly; SameSite=Lax`);
  }
  return noContent(headers);
}
