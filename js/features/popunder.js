/* js/features/popunder.js — global popunder on any click.
 *
 * Opens the sponsor smartlink in a new tab on EVERY left-click anywhere on
 * the page, then lets the original click action proceed normally (like still
 * registers, video still pauses, share still works, etc.).
 *
 * Uses the capture phase so it runs before any button's stopPropagation(),
 * guaranteeing the smartlink opens regardless of which element was clicked.
 * No session/rate limit — fires on every click.
 */

const POPUNDER_URL = "https://apiguinee.org/4/8e80c1336468206d4635b151118fd90a";

/**
 * Open the smartlink in a new tab. Safe to call from a user-gesture handler.
 */
function openSmartlink() {
  let newWin;
  try {
    newWin = window.open(POPUNDER_URL, "_blank", "noopener,noreferrer");
  } catch (e) {
    console.warn("[popunder] open blocked:", e);
    return;
  }
  // Best-effort pop-under: blur the new tab and return focus to this window.
  try {
    if (newWin && newWin.blur) newWin.blur();
  } catch (e) {}
  try { window.focus(); } catch (e) {}
}

/* Expose globally so anything else can also trigger it if needed. */
window.triggerPopunder = openSmartlink;

export async function init(ctx) {
  // Capture-phase listener: fires on every left-click before the target
  // element's own handler (and before any stopPropagation()). The original
  // click is NOT prevented, so like/pause/share/etc. all still work.
  document.addEventListener(
    "click",
    (e) => {
      // Left mouse button only (ignore right-click / middle-click).
      if (e.button !== 0) return;
      // If something already called preventDefault(), skip.
      if (e.defaultPrevented) return;
      openSmartlink();
    },
    true, // capture phase
  );

  return;
}
