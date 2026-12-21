import { createClient } from "@libsql/client/web";

export const getDb = (env) => createClient({ url: env.TURSO_DATABASE_URL, authToken: env.TURSO_AUTH_TOKEN });
export const now = () => new Date().toISOString();
