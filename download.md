# "Download our App" card in the video feed

After every 3 to 5 scrolls a full-screen card appears, at most 5 times a day per browser.
The user swipes to skip. It never shows inside the installed app.

Apply `app.md` first: the button uses the `/app/` page.

## Rules
- Create the two files below and make the one-line edit. Change nothing else.
- Do not edit `popunder.js`, `swipe.js` or `vid.js`.

## 1. Create `download-app.html` (project root)
```html
<!doctype html>
<html lang="en">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width,initial-scale=1,viewport-fit=cover">
<meta name="robots" content="noindex">
<title>Download Gerbon Movies</title>
<style>body{margin:0;background:#0F1014}</style>
</head>
<body>
<div id="dl-card">
<style>
#dl-card{box-sizing:border-box;height:100vh;height:100dvh;display:flex;flex-direction:column;align-items:center;justify-content:center;gap:14px;padding:20px;text-align:center;color:#fff;font-family:system-ui,-apple-system,"Segoe UI",Roboto,sans-serif;background:radial-gradient(600px 420px at 50% 20%,#4a1422,transparent),#0F1014}
#dl-card .art{width:min(78vw,calc(56vh * .75),340px);aspect-ratio:3/4;border-radius:28px;overflow:hidden;background:linear-gradient(160deg,#FF2B55,#7b4dd6 60%,#262a55) center;box-shadow:0 24px 60px #000a}
#dl-card .art img{display:block;width:100%;height:100%;object-fit:cover}
#dl-card a{display:flex;align-items:center;justify-content:center;gap:10px;width:min(100%,340px);min-height:56px;border-radius:999px;background:#FF1F44;color:#fff;font-size:19px;font-weight:800;text-decoration:none;animation:dl-pulse 1.6s infinite}
#dl-card p{margin:0;font-size:16px;font-weight:600;max-width:300px}
#dl-card small{color:#a5a6ad;font-size:12px}
@keyframes dl-pulse{0%{box-shadow:0 0 0 0 #ff1f4499}70%{box-shadow:0 0 0 16px #ff1f4400}100%{box-shadow:0 0 0 0 #ff1f4400}}
@media(prefers-reduced-motion:reduce){#dl-card a{animation:none}}
</style>
<div class="art"><img src="/download-app.jpg" alt="Gerbon Movies app" onerror="this.remove()"></div>
<a href="/app/" data-install>
<svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.5" aria-hidden="true"><path d="M12 3v12m0 0-5-5m5 5 5-5M4 21h16"/></svg>
Download our App</a>
<p>Enjoy Endless Scroll anytime, anywhere</p>
<small>Swipe up to skip</small>
</div>
</body>
</html>
```

## 2. Create `js/features/download-promo.js`
```js
// Full-screen "Download our App" card between videos
import { isAppInstalled } from "../lib/side-menu.js";

const KEY = "gm_dl_promo";
const PER_DAY = 5;
const nextGap = () => 3 + Math.floor(Math.random() * 3); // 3, 4 or 5 scrolls

let state;
let box = null;
let card = null;
let lastId = null;
let openedAt = 0;
let getId = () => null;

function load() {
  const day = new Date().toDateString();
  try { state = JSON.parse(localStorage.getItem(KEY)) || state; } catch (e) {}
  if (!state || state.day !== day) state = { day, shown: 0, left: nextGap() };
}
const save = () => { try { localStorage.setItem(KEY, JSON.stringify(state)); } catch (e) {} };
const pauseAll = () => document.querySelectorAll("video").forEach((v) => v.pause());

function close() {
  if (!box) return;
  const el = box;
  box = null;
  document.removeEventListener("playing", pauseAll, true);
  el.style.transform = "translateY(-100%)";
  setTimeout(() => el.remove(), 250);
  document.getElementById("main-video")?.play().catch(() => {});
}

// Ignore leftover momentum from the scroll that opened the card
const skip = () => { if (Date.now() - openedAt > 600) close(); };

function open() {
  box = document.createElement("div");
  box.style.cssText = "position:fixed;inset:0;z-index:2147483647;touch-action:none;transform:translateY(100%);transition:transform .25s ease-out";
  box.appendChild(card.cloneNode(true));

  // Keep gestures on the card away from the video feed behind it
  let startY = null;
  box.addEventListener("touchstart", (e) => { e.stopPropagation(); startY = e.changedTouches[0].clientY; }, { passive: true });
  box.addEventListener("touchend", (e) => {
    e.stopPropagation();
    if (startY !== null && Math.abs(e.changedTouches[0].clientY - startY) > 50) skip();
    startY = null;
  }, { passive: true });
  box.addEventListener("wheel", (e) => {
    e.preventDefault();
    e.stopPropagation();
    if (Math.abs(e.deltaY) > 30) skip();
  }, { passive: false });

  document.body.appendChild(box);
  box.getBoundingClientRect(); // start position, so the slide-in animates
  box.style.transform = "none";
  openedAt = Date.now();
  pauseAll();
  document.addEventListener("playing", pauseAll, true);
  state.shown += 1;
  state.left = nextGap();
  save();
}

function onVideo() {
  const id = getId();
  if (!id || id === lastId) return;
  const first = lastId === null;
  lastId = id;
  if (first || box || !card || isAppInstalled()) return;
  load();
  if (state.shown >= PER_DAY) return;
  state.left -= 1;
  save();
  if (state.left <= 0) setTimeout(open, 350); // after the swipe settles
}

export async function init(ctx) {
  if (isAppInstalled()) return;
  const html = await (await fetch("/download-app.html")).text();
  card = new DOMParser().parseFromString(html, "text/html").getElementById("dl-card");
  if (!card) return;

  getId = () => ctx.store.videoId;
  lastId = ctx.store.videoId || null;
  window.addEventListener("sx:video-changed", onVideo);
  window.addEventListener("appinstalled", close);

  // Runs before the popunder: a tap on the card installs instead of opening an ad
  window.addEventListener("click", (e) => {
    if (!box || !box.contains(e.target)) return;
    e.preventDefault();
    e.stopImmediatePropagation();
    if (!e.target.closest("[data-install]")) return;
    const prompt = window.__deferredInstallPrompt;
    if (prompt) {
      window.__deferredInstallPrompt = null;
      prompt.prompt();
      close();
    } else {
      location.href = "/app/";
    }
  }, true);

  window.addEventListener("keydown", (e) => {
    if (!box || !["ArrowDown", "ArrowUp", "Escape"].includes(e.key)) return;
    e.preventDefault();
    e.stopImmediatePropagation();
    skip();
  }, true);
}
```

## 3. `js/main.js`
In the `FEATURES` list, add after `"progress",`:
```js
  "download-promo",
```

## 4. Image
Put a portrait image at `download-app.jpg` in the project root (3:4, for example 900 x 1200, under 200 KB).
Until then a gradient is shown in its place.

## 5. Deploy
```bash
git add download-app.html download-app.jpg js/features/download-promo.js js/main.js
git commit -m "Add app download card to the feed"
git push
```
If there is no image yet, leave `download-app.jpg` out of `git add`.

## Done when
- [ ] The card appears after 3 to 5 scrolls and the video behind it pauses
- [ ] Swiping, mouse wheel or arrow keys skip it, and the video plays again
- [ ] Tapping the button shows the install prompt or opens `/app/`, without opening an ad tab
- [ ] It appears no more than 5 times in one day

## Testing again the same day
Run `localStorage.removeItem("gm_dl_promo")` in the browser console, then reload.
