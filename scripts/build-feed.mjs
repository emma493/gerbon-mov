// Checks videos.json and writes feed.json (what the website receives)
import { readFileSync, writeFileSync } from "node:fs";

const fail = (msg) => { console.error("videos.json: " + msg); process.exit(1); };
let data;
try { data = JSON.parse(readFileSync("videos.json", "utf8")); } catch (e) { fail(e.message); }
if (!Array.isArray(data.videos) || !Array.isArray(data.creators)) fail('needs "videos" and "creators" lists');

for (const key of ["videos", "creators"]) {
  const ids = new Set();
  for (const [i, x] of data[key].entries()) {
    if (!x || typeof x.id !== "string" || !x.id) fail(`${key} #${i + 1} has no id`);
    if (ids.has(x.id)) fail(`${key}: id "${x.id}" is used twice`);
    ids.add(x.id);
  }
}
const creators = new Set(data.creators.map((c) => c.id));
for (const v of data.videos) {
  if (!/^https?:\/\//.test(v.direct_url || "")) console.warn(`warning: ${v.id} has no valid direct_url`);
  if (v.creatorId && !creators.has(v.creatorId)) console.warn(`warning: ${v.id} has unknown creatorId ${v.creatorId}`);
}

const on = (x) => x.is_active !== false;
const feed = {
  videos: data.videos.filter(on).map((v) => ({ ...v, hashtags: v.hashtags ?? [], is_active: true })),
  creators: data.creators.filter(on).map((c) => ({ ...c, is_active: true })),
};
if (!feed.videos.length) fail("no active videos");
const out = JSON.stringify(feed);
if (Buffer.byteLength(out) > 24 * 1024 * 1024) fail("feed is over Cloudflare's 25 MiB file limit");
writeFileSync("feed.json", out);
console.log(`feed.json: ${feed.videos.length} videos, ${(Buffer.byteLength(out) / 1e6).toFixed(2)} MB`);
