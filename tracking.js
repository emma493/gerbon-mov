/**
 * tracking.js - Gerbon Movies Video Data Engine (view counting v2)
 *
 * VIEW COUNTING CONTRACT (Admin + Trending read videos.views / events):
 *  1. window.trackVideoView(id) is called ONLY from js/features/player.js
 *     activateVideo(). It never counts by itself: it ARMS a pending view.
 *  2. A view is committed only after the video has really PLAYED for
 *     VIEW_MIN_PLAY_SECONDS. Dead links, instant flicks and paused videos
 *     never count.
 *  3. One view per video per browser-tab session (sessionStorage), so
 *     A -> B -> A, reloads and replays do not re-count.
 *  4. Commit = POST /api/view: counter +1 and one video_view event.
 *     If the video doc no longer exists the whole batch fails: no
 *     stub doc is created and no orphan event is logged.
 *  Do NOT call trackVideoView from vid.js getNextVideo()/getVideoAt().
 */

/* globals */

const VIEW_MIN_PLAY_SECONDS = 3;
const VIEWED_KEY = "sx_viewed_v1";
const VIEWED_MAX = 500;
let _viewedSet = null;
let _pendingView = null; // { id, played, lastT }
let _viewVideoBound = false;

function _loadViewed() {
  if (_viewedSet) return _viewedSet;
  try {
    const arr = JSON.parse(sessionStorage.getItem(VIEWED_KEY) || "[]");
    _viewedSet = new Set(Array.isArray(arr) ? arr : []);
  } catch (e) {
    _viewedSet = new Set();
  }
  return _viewedSet;
}

function hasViewed(id) {
  return _loadViewed().has(id);
}

function markViewed(id) {
  const set = _loadViewed();
  set.add(id);
  try {
    sessionStorage.setItem(VIEWED_KEY, JSON.stringify([...set].slice(-VIEWED_MAX)));
  } catch (e) {}
}

// Accumulates REAL playback time of the pending video from timeupdate.
// Pauses, seeks, source swaps and stalls reset the base so they never add time.
function onViewTime(ev) {
  const p = _pendingView;
  if (!p) return;
  const v = ev.target;
  if (v.paused || v.seeking || v.ended) {
    p.lastT = null;
    return;
  }
  const t = v.currentTime;
  if (p.lastT !== null) {
    const dt = t - p.lastT;
    if (dt > 0 && dt < 2) p.played += dt;
  }
  p.lastT = t;
  let need = VIEW_MIN_PLAY_SECONDS;
  const d = v.duration;
  if (isFinite(d) && d > 0) need = Math.min(need, d * 0.8); // very short clips
  if (p.played >= need) commitView(p.id);
}

function bindViewVideo() {
  if (_viewVideoBound) return true;
  const v = document.getElementById("main-video");
  if (!v) return false;
  _viewVideoBound = true;
  v.addEventListener("timeupdate", onViewTime);
  const resetBase = () => {
    if (_pendingView) _pendingView.lastT = null;
  };
  ["loadstart", "emptied", "seeking", "seeked", "pause", "waiting"].forEach((n) =>
    v.addEventListener(n, resetBase)
  );
  return true;
}

function commitView(videoId) {
  _pendingView = null;
  if (!videoId || hasViewed(videoId)) return;
  markViewed(videoId);
  recordView(videoId);
}

async function recordView(videoId) {
  if (!videoId) return;

  const _ref = parseReferral();

  const eventPayload = {
    event_type: "video_view",
    video_id: videoId,
    userId: window.shortxxIdentity || "ANONYMOUS",
    user_agent: navigator.userAgent || "",
    device_type: detectDeviceType(),
    app_type: detectAppType(),
    referral_group: _ref.group,
    referrer_host: _ref.host || "Direct",
    utm_source: _ref.utm_source || "",
    utm_medium: _ref.utm_medium || "",
    utm_campaign: _ref.utm_campaign || "",
    landing_page: (location.pathname + location.search).slice(0, 200),
    country: (window.shortxxCountry || "GH"),
    country_source: (window.shortxxCountrySource || "client-locale"),
    referrer: document.referrer || "Direct",
  };

  fetch("/api/view", {
    method: "POST", keepalive: true,
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(eventPayload),
  }).catch((err) => {
    console.warn("[views] not counted:", videoId, err);
  });
}

// Arms a pending view for the video that was just activated. Counted later by
// onViewTime() once it has really played (see contract in the file header).
window.trackVideoView = function (videoId) {
  if (!videoId) return;
  if (!bindViewVideo()) {
    document.addEventListener("DOMContentLoaded", bindViewVideo, { once: true });
  }
  if (hasViewed(videoId)) {
    _pendingView = null;
    return;
  }
  _pendingView = { id: videoId, played: 0, lastT: null };
};

function detectDeviceType() {
  const ua = (navigator.userAgent || "").toLowerCase();
  if (/tablet|ipad|playbook|silk/.test(ua)) return "Tablet";
  if (/mobile|iphone|ipod|android|blackberry|windows phone/.test(ua)) return "Mobile";
  return "Desktop";
}

function detectAppType() {
  try {
    if (window.matchMedia && window.matchMedia("(display-mode: standalone)").matches) return "PWA";
  } catch (e) {}
  if (window.navigator && window.navigator.standalone === true) return "PWA";
  return "Browser";
}

function parseReferral() {
  try {
    const params = new URLSearchParams(location.search || "");
    const utm_source = (params.get("utm_source") || "").slice(0, 80);
    const utm_medium = (params.get("utm_medium") || "").slice(0, 80);
    const utm_campaign = (params.get("utm_campaign") || "").slice(0, 80);
    const click_id = params.get("gclid") || params.get("fbclid") || params.get("msclkid") || "";
    const ref = document.referrer || "";
    let host = "";
    try { host = ref ? new URL(ref).hostname.toLowerCase() : ""; } catch (e) { host = ref.toLowerCase(); }
    // Internal navigation (same host) counts as Direct, not Organic.
    let selfHost = "";
    try { selfHost = (location.hostname || "").toLowerCase(); } catch (e) {}
    if (host && selfHost && host === selfHost) {
      return { group: "Direct", host: host.slice(0, 120), utm_source, utm_medium, utm_campaign, click_id: String(click_id).slice(0, 80) };
    }
    if (utm.includes("google") || host.includes("google")) return { group: "Google", host: host.slice(0, 120), utm_source, utm_medium, utm_campaign, click_id: String(click_id).slice(0, 80) };
    if (!ref && !utm_source) return { group: "Direct", host: "", utm_source, utm_medium, utm_campaign, click_id: "" };
    if (/facebook|instagram|tiktok|twitter|x\.com|youtube|snap|whatsapp|telegram/.test(utm + " " + host)) return { group: "Social", host: host.slice(0, 120), utm_source, utm_medium, utm_campaign, click_id: String(click_id).slice(0, 80) };
    return { group: "Organic", host: host.slice(0, 120), utm_source, utm_medium, utm_campaign, click_id: String(click_id).slice(0, 80) };
  } catch (e) {
    return { group: "Direct", host: "", utm_source: "", utm_medium: "", utm_campaign: "", click_id: "" };
  }
}

// Video-ad interstitial removed — no-op stub so already-cached pages
// calling window.trackPromoEvent() can't throw. Historical promo_*
// events stay in Firestore as read-only history.
window.trackPromoEvent = function () {};
