import { createClient } from "@libsql/client";
import { readFileSync, existsSync } from "node:fs";

const db = createClient({ url: process.env.TURSO_DATABASE_URL, authToken: process.env.TURSO_AUTH_TOKEN });
const load = (c) => existsSync(`backup/${c}.json`) ? JSON.parse(readFileSync(`backup/${c}.json`, "utf8")) : [];

async function run(stmts) {
  for (let i = 0; i < stmts.length; i += 200) await db.batch(stmts.slice(i, i + 200), "write");
}

async function importTable(table) {
  const cols = (await db.execute(`PRAGMA table_info(${table})`)).rows.map((r) => r.name);
  const stmts = load(table).map((row) => {
    if (table === "videos") row.created_at ||= row.createdAt;
    if (table === "events") row.timestamp ||= row.createdAt;
    const used = cols.filter((c) => row[c] !== undefined && row[c] !== null);
    return {
      sql: `INSERT OR REPLACE INTO ${table} (${used.join(",")}) VALUES (${used.map(() => "?").join(",")})`,
      args: used.map((c) => typeof row[c] === "boolean" ? Number(row[c])
        : typeof row[c] === "object" ? JSON.stringify(row[c]) : row[c]),
    };
  });
  await run(stmts);
  console.log(table, stmts.length);
}

for (const t of ["videos", "creators", "users", "events"]) await importTable(t);

for (const col of ["site_config", "photo_links", "admin_analytics", "daily_analytics"]) {
  await run(load(col).map(({ id, ...data }) => ({
    sql: "INSERT OR REPLACE INTO kv (key, value) VALUES (?, ?)", args: [`${col}/${id}`, JSON.stringify(data)],
  })));
}

// Add the 4 daily shards together
const totals = new Map();
for (const { id, day, ...fields } of load("analytics")) {
  const walk = (o, prefix) => {
    for (const [k, v] of Object.entries(o)) {
      if (typeof v === "number") {
        const key = `${day}|${prefix}${k}`;
        totals.set(key, (totals.get(key) || 0) + v);
      } else if (v && typeof v === "object") walk(v, `${prefix}${k}.`);
    }
  };
  walk(fields, "");
}
await run([...totals].map(([key, n]) => ({
  sql: "INSERT OR REPLACE INTO stats (day, metric, n) VALUES (?, ?, ?)", args: [...key.split("|"), n],
})));
console.log("stats rows:", totals.size);
