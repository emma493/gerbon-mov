import { createClient } from "@libsql/client";
import { readFileSync } from "node:fs";

const db = createClient({ url: process.env.TURSO_DATABASE_URL, authToken: process.env.TURSO_AUTH_TOKEN });
await db.executeMultiple(readFileSync("db/schema.sql", "utf8"));
console.log("Schema applied");
