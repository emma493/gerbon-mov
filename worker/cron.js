import { getDb, now } from "./db.js";

// Deletes in small chunks so one run never times out; leftovers go the next day
async function prune(db, table, column, before) {
  for (let i = 0; i < 20; i++) {
    const r = await db.execute({
      sql: `DELETE FROM ${table} WHERE rowid IN (SELECT rowid FROM ${table} WHERE ${column} < ? LIMIT 2000)`,
      args: [before],
    });
    if (r.rowsAffected < 2000) return;
  }
}

export async function runCron(env) {
  const db = getDb(env);
  const ago = (d) => new Date(Date.now() - d * 864e5).toISOString();
  const keep = Math.max(90, Number(env.EVENT_RETENTION_DAYS) || 90);
  await prune(db, "markers", "expireAt", now());
  await prune(db, "presence", "seen", ago(1));
  await prune(db, "events", "timestamp", ago(keep));
  await db.execute({
    sql: "INSERT INTO kv (key, value) VALUES ('system/cron', ?) ON CONFLICT(key) DO UPDATE SET value = excluded.value",
    args: [JSON.stringify({ at: now() })],
  });
}
