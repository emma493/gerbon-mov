// js/features/app-gate.js
// Shows /app (app.html) after a random 3-5 scrolls, max 5 times per 24 hours.
// No timer, no overlay — redirects to a real page like the old ads.html gate.
'use strict';

const STORAGE_KEY = 'gm_app_gate';
const APP_URL = '/app';
const LIMIT_MIN = 3;
const LIMIT_MAX = 5;
const MAX_PER_DAY = 5;
// Minimum ms between counted scrolls so touchmove/wheel rapid-fire
// during one physical gesture counts as a single scroll.
const SCROLL_DEBOUNCE_MS = 200;

function todayKey() {
  return new Date().toDateString();
}

function loadState() {
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (!raw) return null;
    const state = JSON.parse(raw);
    if (state && state.day && typeof state.count === 'number') return state;
  } catch (e) {}
  return null;
}

function saveState(state) {
  try {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(state));
  } catch (e) {}
}

function isAppInstalled() {
  return (
    matchMedia('(display-mode: standalone)').matches ||
    navigator.standalone === true
  );
}

export function init(ctx) {
  if (isAppInstalled()) return;

  let state = loadState();
  if (!state || state.day !== todayKey()) {
    state = { day: todayKey(), count: 0 };
  }

  // Already shown 5 times today — stop.
  if (state.count >= MAX_PER_DAY) return;

  // Random threshold: 3, 4, or 5 scrolls.
  const limit = LIMIT_MIN + Math.floor(Math.random() * (LIMIT_MAX - LIMIT_MIN + 1));
  let count = 0;
  let lastCountTime = 0;

  function onScroll() {
    const now = Date.now();
    // Ignore rapid-fire events from the same scroll gesture.
    if (now - lastCountTime < SCROLL_DEBOUNCE_MS) return;
    lastCountTime = now;

    count++;
    if (count >= limit) {
      state.count += 1;
      saveState(state);
      sessionStorage.setItem('gerbon_return_url', location.href);

      // Unwire so we don't keep counting after the redirect decision.
      window.removeEventListener('wheel', onScroll);
      window.removeEventListener('touchmove', onScroll);
      const feed = document.querySelector('.snap-feed');
      if (feed) feed.removeEventListener('scroll', onScroll);

      location.href = APP_URL;
    }
  }

  window.addEventListener('wheel', onScroll, { passive: true });
  window.addEventListener('touchmove', onScroll, { passive: true });

  const feed = document.querySelector('.snap-feed');
  if (feed) feed.addEventListener('scroll', onScroll, { passive: true });
}
