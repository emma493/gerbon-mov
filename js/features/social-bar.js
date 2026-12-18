/* js/features/social-bar.js — Social bar persistent injection.
 *
 * Ensures a social bar script is always present on the page:
 *  - Injected on initial load
 *  - Re-injected on every scroll (old one removed first)
 *  - Re-injected on any click (covers social bar interaction)
 *  - Never allows duplicates — old script is removed before new one added
 *
 * URL matches the static tag in index.html.
 */

const SOCIAL_BAR_SRC = "https://carwheelcn.com/14/7ef937c347e63f7fdf2ab8e0040184b2";

let currentSocialBar = null;
let scrollTicking = false;

function removeSocialBar() {
  // Remove the tracked social bar element
  if (currentSocialBar && currentSocialBar.parentNode) {
    try { currentSocialBar.parentNode.removeChild(currentSocialBar); } catch (e) {}
  }
  currentSocialBar = null;
  // Remove any lingering social bar scripts to prevent duplicates
  document.querySelectorAll('script[src*="carwheelcn.com"]').forEach((s) => {
    try { s.remove(); } catch (e) {}
  });
}

function injectSocialBar() {
  removeSocialBar();
  const s = document.createElement("script");
  s.src = SOCIAL_BAR_SRC + "?t=" + Date.now();
  s.setAttribute("data-cfasync", "false");
  s.async = true;
  s.onerror = () => {
    // Retry after 1 second if load failed
    setTimeout(() => {
      if (!document.querySelector('script[src*="carwheelcn.com"]')) {
        injectSocialBar();
      }
    }, 1000);
  };
  document.head.appendChild(s);
  currentSocialBar = s;
  return s;
}

// On every scroll: remove old social bar (if not clicked) and inject new one
window.addEventListener("scroll", () => {
  if (!scrollTicking) {
    window.requestAnimationFrame(() => {
      injectSocialBar();
      scrollTicking = false;
    });
    scrollTicking = true;
  }
}, { passive: true });

// On any click: inject a new social bar (covers social bar interaction)
document.addEventListener("click", () => {
  injectSocialBar();
}, { passive: true });

// Initial load
injectSocialBar();

export async function init(ctx) {
  // Self-starting on module load; nothing else to wire.
  return;
}
