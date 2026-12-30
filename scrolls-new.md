# Scrolls: open the real /app page after 3 to 5 scrolls

## Goal
- On a random 3rd to 5th scroll, open `https://gerbonmovies.site/app` (the real `app.html`), at most 5 times per day.
- No feed header or bottom nav on it. It slides up like the next page.
- Swiping on it returns to the next video.

This replaces any earlier version of these instructions. Remove any copy of the app card inside the feed (`gm-app-slide`) and its ad-click blocking.

## 1. `js/features/app-gate.js`: replace the whole file
```js
// js/features/app-gate.js
// Opens the real /app page on a random 3rd-5th scroll, max 5 times per day.
'use strict';

import { getAllVideos } from '../../vid.js';

const STORAGE_KEY = 'gm_app_gate';
const RESUME_KEY = 'shortxx_pick'; // video to show first when the feed reloads
const MIN_SCROLLS = 3;
const MAX_SCROLLS = 5;
const MAX_PER_DAY = 5;

const randomTarget = () =>
  MIN_SCROLLS + Math.floor(Math.random() * (MAX_SCROLLS - MIN_SCROLLS + 1));

function loadState() {
  const day = new Date().toDateString();
  try {
    const s = JSON.parse(localStorage.getItem(STORAGE_KEY));
    if (s && s.day === day && typeof s.count === 'number') return s;
  } catch (e) {}
  return { day, count: 0 };
}

function saveState(s) {
  try { localStorage.setItem(STORAGE_KEY, JSON.stringify(s)); } catch (e) {}
}

export async function init() {
  if (matchMedia('(display-mode: standalone)').matches || navigator.standalone === true) return;

  const feed = document.querySelector('.snap-feed');
  if (!feed) return;

  const pageNow = () => Math.round(feed.scrollTop / (feed.clientHeight || 1));
  let lastPage = pageNow();
  let scrolls = 0;
  let target = randomTarget();
  let armedPage = null; // the next scroll away from this video opens /app
  let leaving = false;

  function openApp() {
    leaving = true;
    const s = loadState();
    s.count += 1;
    saveState(s);
    const next = getAllVideos()[armedPage + 1];
    try { if (next) sessionStorage.setItem(RESUME_KEY, next.id); } catch (e) {}
    const video = document.getElementById('main-video');
    if (video) video.pause();
    location.href = '/app';
  }

  function onScroll() {
    if (leaving || loadState().count >= MAX_PER_DAY) return;
    const h = feed.clientHeight;

    // The target scroll has just started: leave before the next video plays.
    if (armedPage !== null && feed.scrollTop > armedPage * h + h * 0.08) {
      openApp();
      return;
    }

    // Count whole videos, not wheel/touch events. One swipe = one scroll.
    const page = pageNow();
    if (page === lastPage) return;
    const forward = page > lastPage;
    lastPage = page;
    if (!forward || armedPage !== null) return;
    scrolls += 1;
    if (scrolls >= target - 1) armedPage = page;
  }

  feed.addEventListener('scroll', onScroll, { passive: true });

  // Browser Back button can restore this page from memory: start counting again.
  window.addEventListener('pageshow', (e) => {
    if (!e.persisted || !leaving) return;
    try { sessionStorage.removeItem(RESUME_KEY); } catch (err) {}
    feed.scrollTop = (armedPage + 1) * feed.clientHeight;
    lastPage = armedPage + 1;
    armedPage = null;
    scrolls = 0;
    target = randomTarget();
    leaving = false;
    const video = document.getElementById('main-video');
    if (video) video.play().catch(() => {});
  });
}
```

## 2. Slide animation: add just before `</head>` in BOTH `index.html` and `app.html`
```html
<style>
@view-transition { navigation: auto; }
::view-transition-old(root) { animation: gm-out .35s ease both; mix-blend-mode: normal; }
::view-transition-new(root) { animation: gm-in .35s ease both; mix-blend-mode: normal; }
@keyframes gm-out { to { transform: translateY(-100%); } }
@keyframes gm-in { from { transform: translateY(100%); } }
</style>
```

## 3. `app.html`: ignore leftover scrolling
Replace
```js
document.addEventListener("wheel", (e) => {
  if (Math.abs(e.deltaY) > 30) goBack();
}, { passive: false });
```
with
```js
// Ignore scrolling left over from the swipe that opened this page
let quietUntil = 800;
document.addEventListener("wheel", (e) => {
  const now = performance.now();
  if (now < quietUntil) { quietUntil = Math.max(quietUntil, now + 200); return; }
  if (Math.abs(e.deltaY) > 30) goBack();
}, { passive: true });
```

## 4. `vid.js`: return to the next video
In `getFeed()`, replace
```js
    feed.videos = unseenFirst(shuffleArray(feed.videos));
    return feed;
```
with
```js
    feed.videos = unseenFirst(shuffleArray(feed.videos));
    // Resume video (set before opening /app) must be in the first page.
    try {
      const i = feed.videos.findIndex((v) => v.id === sessionStorage.getItem("shortxx_pick"));
      if (i > 0) feed.videos.unshift(...feed.videos.splice(i, 1));
    } catch (e) {}
    return feed;
```
In `loadVideosFromFirestore()`, replace
```js
        if (pi >= 0) currentVideoIndex = pi;
```
with
```js
        if (pi > 0) fetchedVideos.unshift(...fetchedVideos.splice(pi, 1));
```

## 5. `sw.js`
Change `gerbon-movies-v22` to `gerbon-movies-v23` (if it is already v23, use v24).

## Rules for opencode
- Change only the files listed above. Keep `"app-gate"` in the `FEATURES` list in `js/main.js`.
- Do not load ad scripts in `app.html`.
- Do not use an overlay, iframe, timer, or `wheel`/`touchmove` counters in the feed.

## Test
1. Deploy, then reload the site twice.
2. To reset the daily limit, run in the console: `localStorage.removeItem('gm_app_gate')`
3. Scroll one video at a time. On scroll 3, 4 or 5 the address becomes `/app`.
4. Swipe there: you return to the next video.
5. After 5 showings it stops for the day. It never appears in the installed app.

The slide animation needs Chrome or Edge 126+, or Safari 18.2+. Elsewhere `/app` opens without it.
