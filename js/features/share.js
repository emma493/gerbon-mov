/* js/features/share.js — Share button is now just a smartlink opener,
 * same as the Live Cams / Dating icons. No Web Share API, no download. */

const SMARTLINK = "https://apiguinee.org/4/6da2bf64a2569530ed9e482e0af1a966";

export async function init() {
  const shareBtn = document.getElementById("share-btn");
  if (!shareBtn) return;

  shareBtn.addEventListener("click", (e) => {
    e.stopPropagation();
    window.open(SMARTLINK, "_blank");
  });
}
