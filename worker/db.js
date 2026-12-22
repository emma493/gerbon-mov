import { createClient } from "@libsql/client/web";

const clean = (v) => String(v ?? "").replace(/^\uFEFF/, "").trim();
let client;

export function getDb(env) {
  if (client) return client;
  const url = clean(env.TURSO_DATABASE_URL);
  const authToken = clean(env.TURSO_AUTH_TOKEN);
  if (!url || !authToken) throw new Error("Turso URL or token is not set on this Worker");
  return (client = createClient({ url, authToken }));
}
export const now = () => new Date().toISOString();
