import { mkdirSync, writeFileSync, existsSync } from "node:fs";
import cfg from "../admin/firebase-applet-config.json" with { type: "json" };

// Most important first, in case the quota runs out
const COLLECTIONS = ["videos", "creators", "site_config", "photo_links", "admin_analytics",
  "daily_analytics", "analytics", "users", "events"];

const val = (v) =>
  "stringValue" in v ? v.stringValue
  : "integerValue" in v ? Number(v.integerValue)
  : "doubleValue" in v ? v.doubleValue
  : "booleanValue" in v ? v.booleanValue
  : "timestampValue" in v ? v.timestampValue
  : "arrayValue" in v ? (v.arrayValue.values || []).map(val)
  : "mapValue" in v ? obj(v.mapValue.fields)
  : null;
const obj = (f = {}) => Object.fromEntries(Object.entries(f).map(([k, v]) => [k, val(v)]));

mkdirSync("backup", { recursive: true });
for (const col of COLLECTIONS) {
  const file = `backup/${col}.json`;
  if (existsSync(file)) continue; // already exported, so reruns resume
  const rows = [];
  let token = "";
  do {
    const url = `https://firestore.googleapis.com/v1/projects/${cfg.projectId}/databases/(default)/documents/${col}` +
      `?pageSize=300&key=${cfg.apiKey}&pageToken=${encodeURIComponent(token)}`;
    const res = await fetch(url);
    if (!res.ok) throw new Error(`${col}: ${res.status} ${await res.text()}`);
    const json = await res.json();
    for (const d of json.documents || []) rows.push({ id: d.name.split("/").pop(), ...obj(d.fields) });
    token = json.nextPageToken || "";
  } while (token);
  writeFileSync(file, JSON.stringify(rows));
  console.log(col, rows.length);
}
