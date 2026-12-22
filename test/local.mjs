// Runs the Worker against a throwaway local database: node test/local.mjs
import { createClient } from "@libsql/client";
import { execSync } from "node:child_process";
import { rmSync, cpSync, readFileSync, writeFileSync, mkdirSync } from "node:fs";
import assert from "node:assert/strict";

rmSync(".localtest", { recursive: true, force: true });
mkdirSync(".localtest");
cpSync("worker", ".localtest/worker", { recursive: true });
cpSync("worker.js", ".localtest/worker.js");
writeFileSync(".localtest/package.json", '{"type":"module"}');
writeFileSync(".localtest/worker/db.js", `import { createClient } from "@libsql/client";
let c; export const getDb = () => (c ||= createClient({ url: "file:.localtest/t.db" }));
export const now = () => new Date().toISOString();`);
for (let i = 0; i < 2; i++) execSync("node scripts/migrate.mjs",
  { env: { ...process.env, TURSO_DATABASE_URL: "file:.localtest/t.db" }, stdio: "pipe" });

const store = new Map();
globalThis.caches = { default: {
  match: async (r) => store.get(r.url)?.clone(),
  put: async (r, v) => void store.set(r.url, v),
  delete: async (r) => store.delete(r.url),
} };
const { default: worker } = await import("../.localtest/worker.js");
const env = { TURSO_AUTH_TOKEN: "x", IP_SALT: "x" };
const waits = [];
const ctx = { waitUntil: (p) => waits.push(p) };
async function call(path, body, e = env, method) {
  const req = new Request("https://site" + path, body === undefined ? { method: method || "GET", headers: { Origin: "https://site" } } :
    { method: method || "POST", headers: { Origin: "https://site" }, body: JSON.stringify(body) });
  const res = await worker.fetch(req, e, ctx);
  await Promise.all(waits.splice(0));
  return { status: res.status, data: await res.json().catch(() => null) };
}

const bulk = await call("/api/admin/videos/bulk", { items: [{ id: "a", direct_url: "https://x/a.mp4" }, { id: "bad" }] });
assert.deepEqual(bulk.data, { saved: 1, skipped: 1 });
assert.equal((await call("/api/feed")).data.videos.length, 1);
assert.equal((await call("/api/view", { video_id: "a", userId: "bob" })).status, 200);
assert.equal((await call("/api/view", { video_id: "missing" })).status, 200);
assert.equal((await call("/api/like", { id: "a", like: true })).status, 200);
assert.equal((await call("/api/user", { userId: "guest_bob", watchSeconds: 40, completed: 3,
  videos: [{ id: "a", seconds: 40, completes: 3 }] })).status, 200);
const s = (await call("/api/admin/summary?days=7")).data;
assert.equal(s.daily[0].views, 1);
assert.equal(s.daily[0].watchSeconds, 40);
assert.equal(s.totalUsers, 1);
assert.equal((await call("/api/admin/events")).data[0].userId, "guest_bob");
assert.equal((await call("/api/admin/users")).data[0].videosWatched, 3);
assert.equal((await call("/api/admin/stats")).status, 200);
// Every call the admin pages make
const ok = async (path, body, method) => {
  const r = await call("/api/admin/" + path, body, env, method);
  assert.equal(r.status, 200, `${method || (body ? "POST" : "GET")} ${path}`);
  return r.data;
};
for (const p of ["videos", "creators", "users", "online", "events", "events?limit=30", "events?type=video_view",
  "stats?since=2000-01-01", "kv/site_config/og_preview", "kv/admin_analytics/app_stats"]) await ok(p);
await ok("kv/site_config/og_preview", { title: "t" });
await ok("creators/c1", { username: "u", avatarUrl: "", is_active: true });
await ok("videos/v2", { direct_url: "https://x/b.mp4", hashtags: ["a"], is_active: true });
await ok("videos/v2", { category: "girls" }, "PATCH");
await ok("videos/v2", undefined, "DELETE");
await ok("videos", { ids: ["a"] }, "DELETE");
await ok("users/u9", { userId: "u9", status: "Online" });
await ok("users/u9", { status: "Offline" }, "PATCH");
await ok("users/u9", undefined, "DELETE");
await ok("creators/c1", undefined, "DELETE");
await call("/api/hit", undefined);
const today = new Date().toISOString().slice(0, 10);
const seed = (await import("@libsql/client")).createClient({ url: "file:.localtest/t.db" });
await seed.execute({ sql: "INSERT INTO stats VALUES (?, 'visitors', 3), (?, 'pageviews', 5)", args: [today, today] });
const docs = await ok("kvlist/daily_analytics");
assert.equal(docs[0].pageViews, 5);
assert.equal(docs[0].uniqueVisitors.length, 3);
assert.equal((await ok(`kv/daily_analytics/${today}`)).pageViews, 5);
assert.equal((await call("/api/country")).status, 200);
await worker.scheduled({}, env, ctx); await Promise.all(waits.splice(0));
assert.equal((await call("/api/health")).status, 200);
console.log("all local tests passed");
rmSync(".localtest", { recursive: true, force: true });
