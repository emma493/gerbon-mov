// Records each app install once per browser
(function () {
  var busy = false;
  function get(k) { try { return localStorage.getItem(k); } catch (e) { return null; } }
  function set(k, v) { try { localStorage.setItem(k, v); } catch (e) {} }
  function newId() {
    var a = crypto.getRandomValues(new Uint8Array(20));
    return Array.from(a, function (b) { return (b % 36).toString(36); }).join("");
  }
  function send(method) {
    if (busy || get("gm_install_sent")) return;
    busy = true;
    var id = get("gm_install_id") || newId();
    set("gm_install_id", id);
    var card = Date.now() - Number(get("gm_install_card") || 0) < 864e5;
    var source = card ? "feed_card"
      : location.pathname.indexOf("/app") === 0 ? "app_page"
      : method === "first_open" ? "home_screen" : "website";
    fetch("/api/install", {
      method: "POST",
      keepalive: true,
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ id: id, method: method, source: source, tp: navigator.maxTouchPoints || 0 })
    }).then(function (r) {
      if (r.status === 204) set("gm_install_sent", "1");
    }).catch(function () {}).then(function () { busy = false; });
  }
  // Android and desktop Chrome, Edge and Samsung announce installs
  window.addEventListener("appinstalled", function () { send("installed"); });
  // iPhone, iPad and Mac Safari do not: count the first launch from the home screen
  if (window.matchMedia("(display-mode: standalone)").matches || navigator.standalone === true) send("first_open");
})();
