// Safe to run any number of times. Each migration runs once, all or nothing.
import { createClient } from "@libsql/client";
import { readFileSync, readdirSync } from "node:fs";

const clean = (v) => String(v ?? "").replace(/^\uFEFF/, "").trim();
const db = createClient({
  url: clean(process.env.TURSO_DATABASE_URL),
  authToken: clean(process.env.TURSO_AUTH_TOKEN) || undefined,
});

await db.executeMultiple(readFileSync("db/schema.sql", "utf8"));
await db.execute("CREATE TABLE IF NOT EXISTS schema_migrations (name TEXT PRIMARY KEY, applied_at TEXT)");
const done = new Set((await db.execute("SELECT name FROM schema_migrations")).rows.map((r) => r.name));

for (const name of readdirSync("db/migrations").filter((f) => f.endsWith(".sql")).sort()) {
  if (done.has(name)) continue;
  const sql = readFileSync(`db/migrations/${name}`, "utf8");
  const tx = await db.transaction("write");
  try {
    await tx.executeMultiple(sql);
    await tx.execute({ sql: "INSERT INTO schema_migrations VALUES (?, ?)", args: [name, new Date().toISOString()] });
    await tx.commit();
    console.log("applied", name);
  } finally {
    tx.close();
  }
}
console.log("database is up to date");
