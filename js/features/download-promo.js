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

  // Runs before the popunder: a tap on the card installs instead of opening an ad tab
  window.addEventListener("click", (e) => {
    if (!box || !box.contains(e.target)) return;
    e.preventDefault();
    e.stopImmediatePropagation();
    if (!e.target.closest("[data-install]")) return;
    try { localStorage.setItem("gm_install_card", String(Date.now())); } catch (err) {}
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
