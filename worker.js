import { handleCountry, handleHit, handleInstall } from "./worker/analytics.js";
import { handleApi } from "./worker/api.js";

export default {
  async fetch(request, env, ctx) {
    const url = new URL(request.url);
    if (url.pathname.startsWith("/api/")) {
      try {
        if (url.pathname === "/api/country") return handleCountry(request);
        if (url.pathname === "/api/hit") {
          if (!env.TURSO_AUTH_TOKEN || !env.IP_SALT) return new Response(null, { status: 204 });
          return await handleHit(request, env, ctx, url);
        }
        if (url.pathname === "/api/install") return await handleInstall(request, env, url);
        return await handleApi(request, env, ctx, url);
      } catch (e) {
        console.error("api:", request.method, url.pathname, e.stack || e.message);
        return Response.json({ error: "server error" }, { status: 500, headers: { "Cache-Control": "no-store" } });
      }
    }
    // Serve the download-app page at a clean URL without the .html extension
    if (url.pathname === "/download-app") {
      return env.ASSETS.fetch(new Request(new URL("/download-app.html", url.origin).toString(), request));
    }
    const res = await env.ASSETS.fetch(request);
    if (res.status !== 404) return res;
    if (url.pathname !== "/vidadmins" && !url.pathname.startsWith("/vidadmins/")) return res;
    if (/\.[a-z0-9]+$/i.test(url.pathname)) return res;
    url.pathname = "/vidadmins/";
    return env.ASSETS.fetch(new Request(url.toString(), request));
  },
};
