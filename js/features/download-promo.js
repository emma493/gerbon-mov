// Full-screen "Download our App" page between videos
import { isAppInstalled } from "../lib/side-menu.js";

const KEY = "gm_dl_promo";
const PER_DAY = 5;
const nextGap = () => 3 + Math.floor(Math.random() * 3); // 3, 4 or 5 scrolls

let state;
let lastId = null;
let getId = () => null;

function load() {
  const day = new Date().toDateString();
  try { state = JSON.parse(localStorage.getItem(KEY)) || state; } catch (e) {}
  if (!state || state.day !== day) state = { day, shown: 0, left: nextGap() };
}
const save = () => { try { localStorage.setItem(KEY, JSON.stringify(state)); } catch (e) {} };

function onVideo() {
  const id = getId();
  if (!id || id === lastId) return;
  const first = lastId === null;
  lastId = id;
  if (first || isAppInstalled()) return;
  load();
  if (state.shown >= PER_DAY) return;
  state.left -= 1;
  save();
  if (state.left <= 0) {
    try { localStorage.setItem("gm_install_card", String(Date.now())); } catch (err) {}
    location.href = "/download-app.html";
  }
}

export async function init(ctx) {
  if (isAppInstalled()) return;
  getId = () => ctx.store.videoId;
  lastId = ctx.store.videoId || null;
  window.addEventListener("sx:video-changed", onVideo);
}
