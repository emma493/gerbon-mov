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
