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
