// Serves the static site as usual. Only /vidadmins/*, /api/country, /api/hit and /api/* run
// through this Worker (see run_worker_first in wrangler.toml).
//  - /vidadmins/*  : deep links in the admin SPA get the admin index.html
//  - /api/country  : visitor country from Cloudflare (used by vid.js resolveCountry)
//  - /api/hit      : visitor analytics beacon (worker/analytics.js)
//  - /api/*        : public + admin API backed by Turso (worker/api.js)
import { handleCountry, handleHit } from "./worker/analytics.js";
import { handleApi } from "./worker/api.js";
import { getDb, now } from "./worker/db.js";

export default {
  async fetch(request, env, ctx) {
    const reqUrl = new URL(request.url);
    if (reqUrl.pathname === "/api/country") return handleCountry(request);
    if (reqUrl.pathname === "/api/hit") {
      // Analytics is skipped silently until the two secrets exist
      if (!env.TURSO_AUTH_TOKEN || !env.IP_SALT) return new Response(null, { status: 204 });
      return handleHit(request, env, ctx, null, reqUrl); // the db argument is no longer used
    }
    if (reqUrl.pathname.startsWith("/api/")) return handleApi(request, env, ctx, reqUrl);
    const res = await env.ASSETS.fetch(request);
    if (res.status !== 404) return res;
    const url = new URL(request.url);
    // Anything outside /vidadmins keeps the user site's own 404 behaviour.
    if (url.pathname !== "/vidadmins" && !url.pathname.startsWith("/vidadmins/")) return res;
    if (/\.[a-z0-9]+$/i.test(url.pathname)) return res; // real missing file
    url.pathname = "/vidadmins/"; // directory form serves index.html without a redirect
    return env.ASSETS.fetch(new Request(url.toString(), request));
  },
  async scheduled(event, env) {
    await getDb(env).batch([
      { sql: "DELETE FROM markers WHERE expireAt < ?", args: [now()] },
      { sql: "DELETE FROM presence WHERE seen < ?", args: [new Date(Date.now() - 864e5).toISOString()] },
    ], "write");
  },
};
