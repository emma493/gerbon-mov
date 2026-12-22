import { handleCountry, handleHit } from "./worker/analytics.js";
import { handleApi } from "./worker/api.js";
import { follow } from "./worker/reports.js";
import { runCron } from "./worker/cron.js";
import { getDb } from "./worker/db.js";

export default {
  async fetch(request, env, ctx) {
    const url = new URL(request.url);
    if (url.pathname.startsWith("/api/")) {
      try {
        if (url.pathname === "/api/country") return handleCountry(request);
        if (url.pathname === "/api/hit") {
          if (!env.TURSO_AUTH_TOKEN || !env.IP_SALT) return new Response(null, { status: 204 });
          return await handleHit(request, env, ctx, null, url);
        }
        return await handleApi(request, env, ctx, url);
      } catch (e) {
        console.error("api:", request.method, url.pathname, e.stack || e.message);
        return Response.json({ error: "server error" }, { status: 500, headers: { "Cache-Control": "no-store" } });
      }
    }
    if (url.pathname.startsWith("/go/")) {
      try { return await follow(request, env, ctx, url, getDb(env)); }
      catch (e) { console.error("link:", e.message); return Response.redirect(url.origin + "/", 302); }
    }
    const res = await env.ASSETS.fetch(request);
    if (res.status !== 404) return res;
    if (url.pathname !== "/vidadmins" && !url.pathname.startsWith("/vidadmins/")) return res;
    if (/\.[a-z0-9]+$/i.test(url.pathname)) return res;
    url.pathname = "/vidadmins/";
    return env.ASSETS.fetch(new Request(url.toString(), request));
  },
  async scheduled(event, env, ctx) {
    ctx.waitUntil(runCron(env));
  },
};
