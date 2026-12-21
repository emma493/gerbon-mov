// Gerbon Movies visit beacon. First-party only: it talks to /api/hit on this site and loads nothing else.
// It sends: which page, where you came from, and whether the app is installed (PWA). No IP address,
// no name, no email. Honors Do Not Track / Global Privacy Control.
// To exclude your own visits on a device, run once in that browser's console:
//   localStorage.setItem("gm_no_track", "1")
(function () {
  "use strict";
  try { if (localStorage.getItem("gm_no_track") === "1") return; } catch (e) {}

  var PING_MS = 60000;   // "still here" once a minute while the tab is visible
  var MAX_PINGS = 30;    // stops after 30 minutes on one tab (keeps Firestore writes low)

  var path = location.pathname;
  var page = path === "/" || /^\/index(\.html)?$/.test(path) ? "home" : path.indexOf("/@") === 0 ? "creator" : "other";
  var params = new URLSearchParams(location.search);
  var dnt = navigator.doNotTrack === "1" || window.doNotTrack === "1" || navigator.globalPrivacyControl === true;
  var lastSent = 0, pings = 0;

  function send(kind) {
    lastSent = Date.now();
    var payload = { page: page, kind: kind, tp: navigator.maxTouchPoints || 0, dnt: dnt ? 1 : 0 };
    if (kind === "view") {
      payload.ref = document.referrer || "";
      payload.utm = params.get("utm_source") || "";
      payload.pwa = (window.matchMedia && matchMedia("(display-mode: standalone)").matches) || navigator.standalone ? 1 : 0;
    }
    try {
      fetch("/api/hit", {
        method: "POST", keepalive: true, credentials: "same-origin",
        headers: { "Content-Type": "application/json" }, body: JSON.stringify(payload),
      }).catch(function () {});
    } catch (e) { /* analytics must never break a page */ }
  }

  send("view");

  setInterval(function () {
    if (document.visibilityState === "visible" && pings < MAX_PINGS) { pings++; send("ping"); }
  }, PING_MS);
  document.addEventListener("visibilitychange", function () {
    if (document.visibilityState === "visible" && Date.now() - lastSent > PING_MS - 5000) { pings = 0; send("ping"); }
  });
})();
