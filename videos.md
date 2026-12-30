# Serve videos from `videos.json` instead of Turso

`videos.json` becomes the only source of videos and creators. Turso is kept for analytics only.
`/api/feed` returns the same data shape as before, so the UI does not change.

## Rules
- Follow the steps in order. Never change or remove an existing video `id`: shared links, saved videos and watch history depend on it.
- Do not touch the popunder, ad links, `worker/analytics.js` or the database tables.
- Never print or commit `.dev.vars`.

## Step 1: export the database
### Create `scripts/export-videos.mjs`
```js
// One-time export: Turso -> videos.json, then proves it matches the live feed
import { readFileSync, writeFileSync } from "node:fs";
import { isDeepStrictEqual } from "node:util";
import { createClient } from "@libsql/client";

const toml = readFileSync("wrangler.toml", "utf8");
const url = process.env.TURSO_DATABASE_URL || toml.match(/^TURSO_DATABASE_URL\s*=\s*"([^"]+)"/m)?.[1];
const db = createClient({ url, authToken: process.env.TURSO_AUTH_TOKEN });

// Same conversions as worker/api.js
const safeJson = (s, fallback) => { try { return JSON.parse(s) ?? fallback; } catch { return fallback; } };
const video = (r) => ({ ...r, hashtags: safeJson(r.hashtags, []), is_active: !!r.is_active });
const creator = (r) => ({ ...r, is_active: !!r.is_active });

const [v, c] = await db.batch(["SELECT * FROM videos", "SELECT * FROM creators"], "read");
const plain = (result, map) => JSON.parse(JSON.stringify(result.rows.map((r) => map(Object.fromEntries(result.columns.map((k) => [k, r[k]]))))));
const data = { creators: plain(c, creator), videos: plain(v, video) };

if (!data.videos.length) throw new Error("database returned no videos, nothing written");
// One entry per line, so adding videos by hand is easy
const lines = (list) => list.map((x) => "    " + JSON.stringify(x)).join(",\n");
writeFileSync("videos.json", `{\n  "creators": [\n${lines(data.creators)}\n  ],\n  "videos": [\n${lines(data.videos)}\n  ]\n}\n`);
console.log(`wrote videos.json: ${data.videos.length} videos, ${data.creators.length} creators`);

const compare = process.argv[2];
if (compare) {
  const res = await fetch(compare);
  if (!res.ok) throw new Error("live feed answered " + res.status);
  const live = await res.json();
  let same = true;
  for (const key of ["videos", "creators"]) {
    const sort = (list) => [...list].sort((a, b) => String(a.id).localeCompare(String(b.id)));
    const mine = sort(data[key].filter((x) => x.is_active));
    const theirs = sort(live[key]);
    const ok = isDeepStrictEqual(mine, theirs);
    console.log(`${key}: database ${mine.length}, live ${theirs.length}, ${ok ? "IDENTICAL" : "DIFFERENT"}`);
    same &&= ok;
  }
  if (!same) process.exit(1);
}
```

Run it BEFORE changing the worker, so the comparison is with the database feed:
```bash
node --env-file=.dev.vars scripts/export-videos.mjs https://gerbonmovies.site/api/feed
```
Both lines must say `IDENTICAL`. If either says `DIFFERENT`, wait 2 minutes (the live feed is cached) and run it again. If it still differs, STOP.

## Step 2: check and build the feed
### Create `scripts/build-feed.mjs`
```js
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
```

In `package.json`, put `node scripts/build-feed.mjs && ` at the start of the `build` script:
```json
"build": "node scripts/build-feed.mjs && npm ci && npm --prefix admin ci && npm --prefix admin run build",
```
Add `feed.json` on a new line in `.gitignore`, and `videos.json` on a new line in `.assetsignore`.
Do not add `feed.json` to `.assetsignore`.

## Step 3: worker (`worker/api.js`)
Replace the whole `async function feed(env, ctx, url) { ... }` with:
```js
// Built from videos.json at deploy time: no database reads
async function feed(env, url) {
  const file = await env.ASSETS.fetch(new URL("/feed.json", url.origin));
  if (!file.ok) return json({ error: "feed unavailable" }, 500);
  return new Response(file.body, {
    headers: { "Content-Type": "application/json", "Cache-Control": "public, max-age=120" },
  });
}
```
In `handleApi`, change `return feed(env, ctx, url);` to `return feed(env, url);`.

The admin no longer edits videos. In `handleAdmin`, keep the `visitors` line and delete everything below it that handles `videos` (including bulk), `COLS[resource]` and `kv`, so the function ends with:
```js
  if (resource === "visitors" && method === "GET") return visitors(db, url);
  return json({ error: "not found" }, 404);
}
```
Then delete the now unused `bulkVideos`, `upsert`, `COLS`, `safeJson`, `video` and `creator`.

## Step 4: always show unseen videos first
### Create `js/lib/seen.js`
```js
// Remembers watched videos in this browser, oldest first
const KEY = "gm_seen_v1";
const MAX = 10000;

let seen;
try { seen = new Set(JSON.parse(localStorage.getItem(KEY)) || []); } catch (e) { seen = new Set(); }

export function markSeen(id) {
  if (!id) return;
  seen.delete(id); // re-adding moves it to the newest end
  seen.add(id);
  if (seen.size > MAX) seen.delete(seen.values().next().value);
  try { localStorage.setItem(KEY, JSON.stringify([...seen])); } catch (e) { /* blocked or full */ }
}

/** Unseen videos first (in the order given), then the ones watched longest ago. */
export function unseenFirst(list) {
  const rank = new Map([...seen].map((id, i) => [id, i]));
  return [...list].sort((a, b) => (rank.get(a.id) ?? -1) - (rank.get(b.id) ?? -1));
}
```

In `vid.js`, add to the imports:
```js
import { unseenFirst } from "./js/lib/seen.js";
```
In `getFeed()`, replace `shuffleArray(feed.videos);` with:
```js
    feed.videos = unseenFirst(shuffleArray(feed.videos));
```
In `reshuffleLivePool()`, replace the `fetchedVideos = ...` line with:
```js
  fetchedVideos = unseenFirst(shuffleArray([...(base.length ? base : fetchedVideos)]));
```
In `js/features/player.js`, add to the imports:
```js
import { markSeen } from "../lib/seen.js";
```
and make it the line after `store.videoId = videoData.id || null;` in `activateVideo`:
```js
  markSeen(videoData.id);
```

## Step 5: admin is analytics only
- `admin/src/nav.ts`: remove the Creators, Videos, Upload and Users items. Keep Dashboard and all Analytics items.
- `admin/src/App.tsx`: remove the `CreatorsPage`, `VideosPage` and `UploadPage` lazy imports and their three routes.

## Step 6: build and deploy
```bash
npm run build
git add videos.json scripts js vid.js worker admin vidadmins package.json .gitignore .assetsignore
git commit -m "Serve videos from videos.json"
git push
```

## Done when
- [ ] The build prints the same number of active videos as the export comparison
- [ ] The site plays videos with creator names and avatars as before
- [ ] After watching some videos and reloading, different videos come first
- [ ] `/api/feed` works, and the admin shows only Dashboard and Analytics

## Adding videos later
Add one line inside `"videos"` in `videos.json`, with a comma between lines:
```json
{"id":"new-0001","direct_url":"https://example.com/video.mp4","creatorId":null,"caption":"My caption","hashtags":[],"views":0,"likes":0,"created_at":"2026-12-27T12:00:00Z"}
```
- `id` must be new and unique. `direct_url` is the video link.
- `creatorId` is an `id` from `"creators"`, or `null`.
- To hide a video, add `"is_active": false`.

Then run `node scripts/build-feed.mjs` to check for mistakes, commit `videos.json` and push.
