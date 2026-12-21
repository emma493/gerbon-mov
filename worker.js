// Serves the static site as usual. Only /vidadmins and /vidadmins/* run through
// this Worker, so deep links in the admin SPA (e.g. /vidadmins/videos) get the
// admin index.html instead of the user site's 404 page.
export default {
  async fetch(request, env) {
    const res = await env.ASSETS.fetch(request);
    if (res.status !== 404) return res;
    const url = new URL(request.url);
    // Anything outside /vidadmins keeps the user site's own 404 behaviour.
    if (url.pathname !== "/vidadmins" && !url.pathname.startsWith("/vidadmins/")) return res;
    if (/\.[a-z0-9]+$/i.test(url.pathname)) return res; // real missing file
    url.pathname = "/vidadmins/"; // directory form serves index.html without a redirect
    return env.ASSETS.fetch(new Request(url.toString(), request));
  },
};
