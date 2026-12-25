// Gerbon Movies visit beacon. First-party only: it talks to /api/hit on this site and loads nothing else.
// It sends once per page load: where you came from. No IP address,
// no name, no email. Honors Do Not Track / Global Privacy Control.
// To exclude your own visits on a device, run once in that browser's console:
//   localStorage.setItem("gm_no_track", "1")
(function () {
  "use strict";
  try { if (localStorage.getItem("gm_no_track") === "1") return; } catch (e) {}

  var params = new URLSearchParams(location.search);
  var dnt = navigator.doNotTrack === "1" || window.doNotTrack === "1" || navigator.globalPrivacyControl === true;

  try {
    fetch("/api/hit", {
      method: "POST", keepalive: true, credentials: "same-origin",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        tp: navigator.maxTouchPoints || 0, dnt: dnt ? 1 : 0,
        ref: document.referrer || "", utm: params.get("utm_source") || "",
      }),
    }).catch(function () {});
  } catch (e) { /* analytics must never break a page */ }
})();
