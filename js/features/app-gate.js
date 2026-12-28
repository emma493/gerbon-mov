// js/features/app-gate.js
// Puts /app (app.html) into the feed as a normal page that the user scrolls to.
// Appears on a random 3rd-5th scroll, max 5 times per day. No redirect, no overlay.
'use strict';

const STORAGE_KEY = 'gm_app_gate';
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

// Reuse the card from app.html so there is only one design to maintain.
async function loadCard() {
  const res = await fetch('/app');
  if (!res.ok) throw new Error('app page ' + res.status);
  const doc = new DOMParser().parseFromString(await res.text(), 'text/html');
  const card = doc.getElementById('dl-card');
  if (!card) throw new Error('#dl-card not found');
  return card.outerHTML;
}

function buildSlide(html) {
  const slide = document.createElement('div');
  slide.className = 'snap-item gm-app-slide';
  slide.innerHTML = html;

  return slide;
}

async function install() {
  const prompt = window.__deferredInstallPrompt;
  window.__deferredInstallPrompt = null;
  // No native prompt (iOS, in-app browser): open the full page with steps.
  if (!prompt) { location.href = '/app'; return; }
  try { await prompt.prompt(); } catch (err) { location.href = '/app'; }
}

// Keep ad scripts from seeing taps on the app page. Listening on window in the
// capture phase runs before listeners on document. Scrolling is not affected.
function blockAdClicks() {
  ['pointerdown', 'pointerup', 'mousedown', 'mouseup', 'click'].forEach((type) => {
    window.addEventListener(type, (e) => {
      const slide = e.target.closest && e.target.closest('.gm-app-slide');
      if (!slide) return;
      e.stopImmediatePropagation();
      if (type === 'click' && e.target.closest('[data-install]')) {
        e.preventDefault();
        install();
      }
    }, true);
  });
}

function addStyles() {
  const style = document.createElement('style');
  style.textContent = `
    .snap-feed > .gm-app-slide{position:relative;z-index:25;height:100dvh;overflow:hidden;background:#0F1014;scroll-snap-align:start;scroll-snap-stop:always}
    .gm-app-slide #dl-card{height:100%;padding-bottom:calc(3rem + 14px + env(safe-area-inset-bottom))}
  `;
  document.head.appendChild(style);
}

export async function init() {
  if (matchMedia('(display-mode: standalone)').matches || navigator.standalone === true) return;

  const feed = document.querySelector('.snap-feed');
  if (!feed) return;
  if (loadState().count >= MAX_PER_DAY) return;

  const html = await loadCard();
  addStyles();
  blockAdClicks();

  // Move the player's inner wrapper, not the observed shell, so swipe.js
  // does not think the first video came back on screen.
  const player = feed.querySelector('[data-boot] > .snap-item > div');
  const video = document.getElementById('main-video');

  const pageNow = () => Math.round(feed.scrollTop / (feed.clientHeight || 1));
  let lastPage = pageNow();
  let scrolls = 0;
  let target = randomTarget();
  let pending = null;   // slide inserted but not seen yet
  let pausedByUs = false;
  let ticking = false;

  // The player is sticky, so move it together with the app page. This makes
  // the video scroll away like a normal page instead of being covered.
  function movePlayer() {
    const h = feed.clientHeight;
    let shift = 0;
    let onApp = false;
    feed.querySelectorAll(':scope > .gm-app-slide').forEach((slide) => {
      const d = slide.offsetTop - feed.offsetTop - feed.scrollTop;
      if (Math.abs(d) >= h) return;
      shift = d >= 0 ? d - h : d + h;
      if (Math.abs(d) < h / 2) {
        onApp = true;
        if (slide === pending) {
          pending = null;
          const s = loadState();
          s.count += 1;
          saveState(s);
        }
      }
    });
    if (player) player.style.transform = shift ? `translateY(${shift}px)` : '';
    const hint = document.getElementById('unmute-hint');
    if (hint) hint.style.visibility = onApp ? 'hidden' : '';
    if (video) {
      if (onApp && !video.paused) { video.pause(); pausedByUs = true; }
      else if (!onApp && pausedByUs) { pausedByUs = false; video.play().catch(() => {}); }
    }
  }

  // Count whole pages moved, not wheel/touch events. One swipe = one scroll.
  function countScroll() {
    const page = pageNow();
    if (page === lastPage) return;
    const forward = page > lastPage;
    lastPage = page;
    // Only elements with height are pages (ignores scripts etc.).
    const pages = [...feed.children].filter((el) => el.offsetHeight > 0);
    const current = pages[page];
    if (!forward || !current || current.classList.contains('gm-app-slide')) return;
    if (pending || loadState().count >= MAX_PER_DAY) return;

    scrolls += 1;
    // Insert one page early: the NEXT scroll (number `target`) shows it.
    if (scrolls >= target - 1) {
      pending = buildSlide(html);
      feed.insertBefore(pending, pages[page + 1] || null);
      scrolls = 0;
      target = randomTarget();
    }
  }

  feed.addEventListener('scroll', () => {
    if (ticking) return;
    ticking = true;
    requestAnimationFrame(() => {
      ticking = false;
      countScroll();
      movePlayer();
    });
  }, { passive: true });
}
