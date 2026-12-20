/* js/features/popunder-guard.js — Popunder presence guard.
 *
 * Guarantees exactly one popunder script tag exists on the page at all times.
 * On load, scroll, click, visibility change, or video change: checks if the
 * popunder script tag exists. If missing (Adsterra didn't inject one),
 * injects a new one. Never removes an existing popunder script tag —
 * append-only injection.
 *
 * URL matches the static tag in index.html head.
 */

const POPUNDER_SRC = "https://sufae.com/1/b86a22ab3deb956baee44a74d976fdae";

let scrollTicking = false;

function popunderExists() {
  return Boolean(document.querySelector('script[src*="sufae.com/1/"]'));
}

function injectPopunder() {
  const s = document.createElement("script");
  s.src = POPUNDER_SRC + "?t=" + Date.now();
  s.setAttribute("data-cfasync", "false");
  s.async = true;
  document.head.appendChild(s);
  return s;
}

function ensurePopunder() {
  if (!popunderExists()) {
    injectPopunder();
  }
}

// Initial load: make sure popunder exists immediately
ensurePopunder();

// Scroll: user scrolled for many hours — popunder must still exist
window.addEventListener("scroll", () => {
  if (!scrollTicking) {
    window.requestAnimationFrame(() => {
      ensurePopunder();
      scrollTicking = false;
    });
    scrollTicking = true;
  }
}, { passive: true });

// Click: user triggered the popunder — ensure a new one is available if Adsterra
// did not naturally inject a replacement
document.addEventListener("click", () => {
  ensurePopunder();
}, { passive: true });

// Tab visibility: user returned — make sure popunder still exists
document.addEventListener("visibilitychange", () => {
  if (!document.hidden) {
    ensurePopunder();
  }
});

// Export for main.js feature pipeline
export async function init(ctx) {
  // Self-starting on module load; nothing else to wire.
  return;
}
