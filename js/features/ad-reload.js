/* js/features/ad-reload.js — Ad watchdog feature module.
 *
 * Keeps the social bar + popunder scripts alive on every page. If they
 * disappear (removed, clicked, navigated away, or never loaded), they are
 * re-injected with a fresh cache-bust.
 *
 * URLs match the ones statically placed in index.html so there is no
 * duplication between the static tags and this watchdog.
 */

const SOCIAL_BAR_SRC = "https://carwheelcn.com/14/7ef937c347e63f7fdf2ab8e0040184b2";
const POPUNDER_SRC = "https://sufae.com/1/321f4de98120ecb506e22ebe07347840";

function removeAds() {
  document.querySelectorAll('script[src*="carwheelcn.com/14/"]').forEach((s) => s.remove());
  document.querySelectorAll('script[src*="sufae.com/1/"]').forEach((s) => s.remove());
}

function injectScript(src) {
  const s = document.createElement("script");
  s.src = src + "?t=" + Date.now();
  s.setAttribute("data-cfasync", "false");
  s.async = true;
  document.head.appendChild(s);
}

function reloadAds() {
  removeAds();
  injectScript(SOCIAL_BAR_SRC);
  injectScript(POPUNDER_SRC);
}

function adsArePresent() {
  const social = document.querySelector('script[src*="carwheelcn.com/14/"]');
  const pop = document.querySelector('script[src*="sufae.com/1/"]');
  return Boolean(social && pop);
}

// 1. Initial load
reloadAds();

// 2. Watchdog: poll every 10 seconds (softened from 2s). If either ad is
// missing, restore it.
setInterval(function () {
  if (!adsArePresent()) {
    reloadAds();
  }
}, 10000);

// 3. Tab visibility: user came back to this tab — refresh ads
document.addEventListener("visibilitychange", function () {
  if (!document.hidden) {
    reloadAds();
  }
});

// 4. Scroll: user moved on the page — refresh ads if missing
let ticking = false;
window.addEventListener("scroll", function () {
  if (!ticking) {
    window.requestAnimationFrame(function () {
      if (!adsArePresent()) {
        reloadAds();
      }
      ticking = false;
    });
    ticking = true;
  }
});

export async function init(ctx) {
  // Watchdog is self-starting on module load; nothing else to wire.
  return;
}
