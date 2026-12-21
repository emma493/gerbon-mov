// Visitor analytics for Gerbon Movies.
//
//  - Everything is stored as DAILY COUNTERS in analytics/{day}_{shard}. No per-visit log is kept.
//    (4 shards per day, because one Firestore document only takes about 1 write per second.)
//  - "Unique" is decided with small marker documents (avisits, apv). Creating a marker that already
//    exists fails with 409, and that failure is what stops a second count. Markers carry `expireAt`,
//    so a Firestore TTL policy deletes them.
//  - "Online now" is the presence collection (one small doc per visitor, refreshed by pings).
//  - Raw IP addresses are never stored. Visitors are identified by a keyed hash (IP_SALT).
//  - Returning visitors need a first-party cookie (gm_vid: random ID + first day seen).
//    No cookie when the browser sends Do Not Track / Global Privacy Control, or ANALYTICS_COOKIE = "off".
//  - Country comes from Cloudflare (request.cf.country), never from the browser.

export const SHARDS = 4;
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
const hoursFromNow = (h) => new Date(Date.now() + h * 36e5);

// Safe Firestore field name: a-z, 0-9, underscore, never starting with a digit
const key = (s, max = 32) => {
  let k = String(s ?? "").toLowerCase().replace(/[^a-z0-9]+/g, "_").replace(/^_+|_+$/g, "").slice(0, max);
  if (/^[0-9]/.test(k)) k = "x" + k;
  return k;
};

/* One counter write for a day. amounts: { visitors: 1, "countries.GH": 1 } */
const stat = (db, amounts, day) =>
  db.inc(`analytics/${day}_${Math.floor(Math.random() * SHARDS)}`, { day }, amounts);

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

    // Visitor identity: a first-party cookie, unless the person opted out of tracking
    const cookiesOn = env.ANALYTICS_COOKIE !== "off" && b.dnt !== 1;
    const found = cookiesOn && (request.headers.get("Cookie") || "").match(new RegExp(`(?:^|;\\s*)${COOKIE}=(\\d{4}-\\d{2}-\\d{2})\\.([a-z0-9]{16})`));
    const firstDay = found && isDay(found[1]) && found[1] <= day ? found[1] : day;
    const rand = found ? found[2] : randomId(16);
    const returning = !!found && firstDay < day;
    const ip = request.headers.get("CF-Connecting-IP") || "";
    const identity = cookiesOn ? `v|${firstDay}.${rand}|${day}` : `ip|${ip}|${ua}|${day}`;

    ctx.waitUntil(record({
      env, db, day, kind, page, country, agent, returning, identity,
      pwa: b.pwa === 1, source: sourceOf({ ref: b.ref, utm: b.utm }, url.hostname),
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
  const { env, db, day } = c;
  const vh = await hmac(env, c.identity);

  // 1. Presence ("online now")
  await db.commit([db.set(`presence/${vh}`, {
    seen: new Date(), page: c.page, country: c.country, device: c.agent.device, expireAt: hoursFromNow(24),
  })]);
  if (c.kind === "ping") return;

  // 2. One count per visitor per day, with the breakdowns (country, device, browser, OS, source)
  const counts = {
    visitors: 1, [c.returning ? "returningVisitors" : "newVisitors"]: 1,
    ["countries." + c.country]: 1, ["devices." + c.agent.device]: 1,
    ["browsers." + c.agent.browser]: 1, ["os." + c.agent.os]: 1, ["sources." + c.source]: 1,
  };
  if (c.pwa) counts.pwaVisitors = 1;
  await once(db, `avisits/${day}_${vh}`, stat(db, counts, day));

  // 3. Page views, plus one count per visitor per page per day
  const views = { pageviews: 1, ["pages." + c.page]: 1 };
  const fresh = await once(db, `apv/${day}_${vh}_${c.page}`, stat(db, { ...views, ["pageVisitors." + c.page]: 1 }, day));
  if (!fresh) await db.commit([stat(db, views, day)]);
}

// Creates a marker and applies the write in one commit. A 409 means "already counted": returns false.
async function once(db, markerPath, write) {
  try {
    await db.commit([
      db.create(markerPath, { day: markerPath.slice(markerPath.indexOf("/") + 1, markerPath.indexOf("/") + 11), expireAt: hoursFromNow(48) }),
      write,
    ]);
    return true;
  } catch (e) {
    if (e.status === 409) return false;
    throw e;
  }
}
