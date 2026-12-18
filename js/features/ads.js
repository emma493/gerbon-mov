/* js/features/ads.js — Popunder persistent load (social bar handled by
 * js/features/social-bar.js). Keeps popunder script present on the page.
 *
 * This module only manages the popunder to avoid duplicate injection
 * conflicts with social-bar.js which exclusively owns social bar injection.
 */

/* =====================================================================
   INJECTION FUNCTIONS
   ===================================================================== */
const POPUNDER_SRC = "https://sufae.com/1/321f4de98120ecb506e22ebe07347840";

// Sequential counter for unique cache-busting timestamps
let popunderSeq = 0;

function injectPopunder() {
  // Inject a new popunder script. Never removes existing ones.
  const s = document.createElement("script");
  s.src = POPUNDER_SRC + "?t=" + Date.now() + "&i=" + popunderSeq++;
  s.setAttribute("data-cfasync", "false");
  s.async = true;
  document.head.appendChild(s);
  return s;
}

/* =====================================================================
   CONTINUOUS COVERAGE: Overlapping intervals (3ms, 7ms, 12ms)
   Maximum gap between any two consecutive executions: 3ms < 5ms
   ===================================================================== */

// Primary check: every 3ms - most frequent coverage
setInterval(() => {
  try {
    const existingPopunder = document.querySelector(
      'script[src*="sufae.com"]'
    );
    if (!existingPopunder || existingPopunder.readyState === "complete") {
      injectPopunder();
    }
  } catch (e) {
    console.warn("Popunder check error:", e);
  }
}, 3);

// Secondary backup: every 7ms
setInterval(() => {
  try { injectPopunder(); } catch (e) {}
}, 7);

// Tertiary backup: every 12ms
setInterval(() => {
  try { injectPopunder(); } catch (e) {}
}, 12);

/* =====================================================================
   CLICK HANDLER: Re-inject popunder on user click
   ===================================================================== */
document.addEventListener("click", () => {
  try { injectPopunder(); } catch (e) {}
}, { passive: true });

/* =====================================================================
   FAILURE TRACKING & HARD RESET
   ===================================================================== */
let popunderFailureCount = 0;
const MAX_CONSECUTIVE_FAILURES = 5;
const MAX_HARD_RESET_ATTEMPTS = 10;

// Save current video state BEFORE page reload so user can resume watching
function saveVideoStateBeforeReload() {
  try {
    if (window.shortxxCurrentVideoIndex !== undefined) {
      localStorage.setItem("shortxx_ad_reload_video_index",
        String(window.shortxxCurrentVideoIndex));
      return true;
    }
    if (window.store && window.store.current && window.store.current.id) {
      localStorage.setItem("shortxx_ad_reload_video_id",
        String(window.store.current.id));
      if (window.store.currentIndex !== undefined) {
        localStorage.setItem("shortxx_ad_reload_video_index",
          String(window.store.currentIndex));
      }
      return true;
    }
    return false;
  } catch (e) {
    return false;
  }
}

function hardResetAds() {
  saveVideoStateBeforeReload();
  popunderFailureCount = 0;

  let resetAttempts = Number(localStorage.getItem("shortxx_ad_reset_attempts") || "0");
  resetAttempts++;
  localStorage.setItem("shortxx_ad_reset_attempts", String(resetAttempts));

  if (resetAttempts >= MAX_HARD_RESET_ATTEMPTS) {
    location.reload();
    return;
  }

  injectPopunder();
}

/* =====================================================================
   AD PRESENCE MONITORING
   ===================================================================== */

function popunderIsPresent() {
  return !!document.querySelector('script[src*="sufae.com"]');
}

function injectPopunderWithCheck() {
  return new Promise((resolve) => {
    const s = document.createElement("script");
    s.src = POPUNDER_SRC + "?t=" + Date.now() + "&i=" + popunderSeq++;
    s.setAttribute("data-cfasync", "false");
    s.async = true;
    s.onload = () => resolve(true);
    s.onerror = () => resolve(false);
    document.head.appendChild(s);
  });
}

async function handlePopunderOnVideoChange() {
  try {
    if (popunderIsPresent()) return;

    const popunderOk = await injectPopunderWithCheck();

    if (popunderOk) {
      return;
    }

    saveVideoStateBeforeReload();
    location.reload();
  } catch (e) {
    try { saveVideoStateBeforeReload(); } catch (e2) {}
    location.reload();
  }
}

/* =====================================================================
   INITIALIZATION: Called from main.js boot section
   ===================================================================== */
export async function init(ctx) {
  // Initial load: ensure popunder exists immediately.
  injectPopunder();

  // On every video change: check popunder is present; if missing, re-inject.
  window.addEventListener("sx:video-changed", async () => {
    try { await handlePopunderOnVideoChange(); } catch (e) {}
    try { injectPopunder(); } catch (e) {}
  });

  // On any click: fetch and display a new popunder.
  window.addEventListener("click", () => {
    try { injectPopunder(); } catch (e) {}
  }, { passive: true });
}

/* =====================================================================
   On page load after reload: restore video position if saved
   ===================================================================== */
try {
  const savedIndex = localStorage.getItem("shortxx_ad_reload_video_index");
  const savedId = localStorage.getItem("shortxx_ad_reload_video_id");

  if (savedIndex !== null) {
    window.shortxxRestoreVideoIndex = Number(savedIndex);
    localStorage.removeItem("shortxx_ad_reset_attempts");
    localStorage.removeItem("shortxx_ad_reload_video_index");
    localStorage.removeItem("shortxx_ad_reload_video_id");
  } else if (savedId !== null) {
    window.shortxxRestoreVideoId = savedId;
    localStorage.removeItem("shortxx_ad_reset_attempts");
    localStorage.removeItem("shortxx_ad_reload_video_index");
    localStorage.removeItem("shortxx_ad_reload_video_id");
  }
} catch (e) {
  console.warn("Ads: Could not restore video state after reload:", e);
}

/* =====================================================================
   GLOBAL STUBS
   ===================================================================== */
window.sxAdsReloadPopunder = () => { injectPopunder(); };
window.sxAdsRefresh = () => 0;
window.sxAdsStats = () => ({ count: 0, slots: 0 });
