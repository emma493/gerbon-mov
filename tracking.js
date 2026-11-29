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
 *  4. Commit = ONE atomic batch: videos/{id}.views +1 AND one video_view
 *     event. If the video doc no longer exists the whole batch fails: no
 *     stub doc is created and no orphan event is logged.
 *  Do NOT call trackVideoView from vid.js getNextVideo()/getVideoAt().
 */

/* globals firebase */

const firebaseConfig = {
  apiKey: "AIzaSyDcn9_XoHec87DSdfmvW4zPGUGyuK1vUqA",
  authDomain: "favmonet-db.firebaseapp.com",
  projectId: "favmonet-db",
  storageBucket: "favmonet-db.firebasestorage.app",
  messagingSenderId: "630330299831",
  appId: "1:630330299831:web:d47d35d35c7c8a2aa30432",
  measurementId: "G-E3R4VYDCPJ",
};

(function loadFirebaseSDKs() {
  const scripts = [
    "https://www.gstatic.com/firebasejs/12.19.0/firebase-app-compat.js",
    "https://www.gstatic.com/firebasejs/12.19.0/firebase-firestore-compat.js",
  ];

  let loadedCount = 0;
  scripts.forEach((src) => {
    const script = document.createElement("script");
    script.src = src;
    script.onload = () => {
      loadedCount++;
      if (loadedCount === scripts.length) {
        initFirebase();
      }
    };
    document.head.appendChild(script);
  });
})();

function initFirebase() {
  let app = !firebase.apps.length ? firebase.initializeApp(firebaseConfig) : firebase.app();
  
  // Default Firestore database instance (project: favmonet-db)
  const db = app.firestore();

  // Networks that kill the SDK's persistent stream must not silently
  // drop view writes. Long-polling fallback prevents silent failures.
  try {
    db.settings({ experimentalAutoDetectLongPolling: true, merge: true });
  } catch (e) {}

  window.shortxxDb = db;

  // Flush any pending views queued prior to SDK load
  if (window._shortxxPendingViews && window._shortxxPendingViews.length) {
    const pending = [...window._shortxxPendingViews];
    window._shortxxPendingViews = [];
    pending.forEach((id) => recordView(id));
  }
}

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

function classifyReferralGroup() {
  return parseReferral().group;
}

// Country readiness gate: main.js (modular path) and script.js (legacy
// path) resolve window.shortxxCountry right after boot. The first play can
// happen before that, which used to log every early view as "GH". Wait up
// to ~800ms for the real (edge-first) country; the safety timeout resolves
// anyway so views are never dropped for geo. Absent gate = legacy behavior.
function readyCountry() {
  try {
    if (window.shortxxCountry) return Promise.resolve();
    if (window.shortxxCountryReady && typeof window.shortxxCountryReady.then === "function") {
      return Promise.race([
        window.shortxxCountryReady,
        new Promise((resolve) => setTimeout(resolve, 800)),
      ]);
    }
  } catch (e) {}
  return Promise.resolve();
}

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
  if (!window.shortxxDb) {
    // Firebase SDK not loaded yet: queue, initFirebase() flushes via recordView.
    window._shortxxPendingViews = window._shortxxPendingViews || [];
    window._shortxxPendingViews.push(videoId);
    return;
  }
  recordView(videoId);
}

async function recordView(videoId) {
  if (!videoId || !window.shortxxDb) return;

  await readyCountry();

  const db = window.shortxxDb;
  const FV = firebase.firestore.FieldValue;
  const _ref = parseReferral();

  // userId bridges to the signed-in identity when script.js has set one.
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
    timestamp: FV.serverTimestamp(),
    createdAt: new Date().toISOString() // Backup ISO string for legacy queries
  };

  // ONE atomic batch: counter +1 and its event, or neither. update() (not
  // set/merge) means a deleted video fails the whole batch instead of being
  // resurrected as a stub doc.
  const batch = db.batch();
  batch.update(db.collection("videos").doc(videoId), {
    views: FV.increment(1),
    last_viewed: FV.serverTimestamp()
  });
  batch.set(db.collection("events").doc(), eventPayload);
  try {
    await batch.commit();
  } catch (err) {
    console.warn("[views] not counted:", videoId, (err && err.code) || err);
  }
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

// Video-ad interstitial removed — no-op stub so already-cached pages
// calling window.trackPromoEvent() can't throw. Historical promo_*
// events stay in Firestore as read-only history.
window.trackPromoEvent = function () {};