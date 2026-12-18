/* js/features/ad-reload.js — Popunder watchdog feature module.
 *
 * Keeps the popunder script alive on every page. If it disappears
 * (removed, clicked, navigated away, or never loaded), it is
 * re-injected with a fresh cache-bust.
 *
 * Social bar is handled by js/features/social-bar.js — this module
 * only manages the popunder to avoid duplicate injection conflicts.
 */

const POPUNDER_SRC = "https://sufae.com/1/321f4de98120ecb506e22ebe07347840";

function removePopunder() {
  document.querySelectorAll('script[src*="sufae.com/1/"]').forEach((s) => s.remove());
}

function injectScript(src) {
  const s = document.createElement("script");
  s.src = src + "?t=" + Date.now();
  s.setAttribute("data-cfasync", "false");
  s.async = true;
  document.head.appendChild(s);
}

function reloadPopunder() {
  removePopunder();
  injectScript(POPUNDER_SRC);
}

function popunderIsPresent() {
  return Boolean(document.querySelector('script[src*="sufae.com/1/"]'));
}

// 1. Initial load
reloadPopunder();

// 2. Watchdog: poll every 10 seconds. If popunder is missing, restore it.
setInterval(function () {
  if (!popunderIsPresent()) {
    reloadPopunder();
  }
}, 10000);

// 3. Tab visibility: user came back to this tab — refresh popunder
document.addEventListener("visibilitychange", function () {
  if (!document.hidden) {
    reloadPopunder();
  }
});

// 4. Scroll: user moved on the page — refresh popunder if missing
let ticking = false;
window.addEventListener("scroll", function () {
  if (!ticking) {
    window.requestAnimationFrame(function () {
      if (!popunderIsPresent()) {
        reloadPopunder();
      }
      ticking = false;
    });
    ticking = true;
  }
}, { passive: true });

export async function init(ctx) {
  // Watchdog is self-starting on module load; nothing else to wire.
  return;
}
