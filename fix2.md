# Fix 2: KPI cards, rows read, referrers chart and small bugs

Written for https://github.com/emma493/gerbon-mov at commit `56c2653`.

## Rules for opencode
- Make only these changes. Keep CRLF line endings. No new packages.
- Each **Find** block is exact. If one does not match, stop and report it.
- Do not edit `vidadmins/` by hand. Do not delete any data.

## 1. New file `db/migrations/903_daily_totals.sql`
```sql
-- One saved total per finished day, so reports do not re-read old visits.
CREATE TABLE IF NOT EXISTS daily_totals (
  day TEXT PRIMARY KEY,
  visitors INTEGER NOT NULL,
  back INTEGER NOT NULL
) WITHOUT ROWID;

CREATE TABLE IF NOT EXISTS daily_breakdown (
  kind TEXT NOT NULL,
  day TEXT NOT NULL,
  name TEXT NOT NULL,
  n INTEGER NOT NULL,
  host TEXT, lat REAL, lon REAL,
  PRIMARY KEY (kind, day, name)
) WITHOUT ROWID;
```

## 2. `worker/api.js`: replace the visitors section
Delete everything from the line `// Everything the admin Visitors page shows` up to, **not including**,
`async function handleAdmin(`. Keep the `const seen = new Map();` line above it. Put this in its place:

```js
// Everything the admin Visitors and report pages show.
// Finished days come from saved totals; only today is counted live.
const COLS = { countries: "country", cities: "city", sources: "source", devices: "device", browsers: "browser", os: "os" };

async function saveFinishedDays(db, today) {
  const last = (await db.execute("SELECT MAX(day) AS day FROM daily_totals")).rows[0].day || "";
  const yesterday = new Date(Date.parse(today) - 864e5).toISOString().slice(0, 10);
  if (last >= yesterday) return;
  const args = [last, today];
  await db.batch([
    ...Object.entries(COLS).map(([kind, col]) => ({
      sql: `INSERT OR IGNORE INTO daily_breakdown (kind, day, name, n, host, lat, lon)
            SELECT '${kind}', day, COALESCE(${col}, ''), COUNT(*), MAX(referrer), AVG(lat), AVG(lon)
            FROM visits WHERE day > ? AND day < ? GROUP BY day, COALESCE(${col}, '')`,
      args,
    })),
    { sql: `INSERT OR IGNORE INTO daily_totals (day, visitors, back)
            SELECT day, COUNT(*), COALESCE(SUM(is_return), 0) FROM visits WHERE day > ? AND day < ? GROUP BY day`, args },
  ], "write");
}

// Saved days plus today. Takes four arguments: since, until, today, today.
const DAYS = `(SELECT day, visitors, back FROM daily_totals WHERE day >= ? AND day <= ? AND day < ?
  UNION ALL SELECT day, COUNT(*), COALESCE(SUM(is_return), 0) FROM visits WHERE day = ? GROUP BY day)`;

async function visitors(db, url) {
  const hit = seen.get(url.search);
  if (hit && Date.now() - hit.at < 60_000) return json(hit.body);
  const { since, until, today, length } = dates(url);
  await saveFinishedDays(db, today);
  // "" matches no day, so today is left out when the range does not include it
  const days = (from, to) => [from, to, today, from <= today && to >= today ? today : ""];

  const queries = [{ sql: `SELECT day, visitors, back FROM ${DAYS} ORDER BY day DESC`, args: days(since, until) }];
  const field = url.searchParams.get("field");
  if (Object.hasOwn(COLS, field)) {
    const col = COLS[field];
    queries.push({
      sql: `SELECT name, SUM(n) AS n, MAX(host) AS host, AVG(lat) AS lat, AVG(lon) AS lon FROM (
              SELECT name, n, host, lat, lon FROM daily_breakdown WHERE kind = ? AND day >= ? AND day <= ? AND day < ?
              UNION ALL SELECT COALESCE(${col}, ''), COUNT(*), MAX(referrer), AVG(lat), AVG(lon)
              FROM visits WHERE day = ? GROUP BY COALESCE(${col}, '')
            ) GROUP BY name ORDER BY n DESC LIMIT ${field === "countries" ? 250 : 20}`,
      args: [field, ...days(since, until)],
    });
  }

  // Only the Dashboard asks for this: all time, the previous period and the hours of a single day
  const compare = url.searchParams.has("compare");
  if (compare) {
    const before = new Date(Date.parse(since) - length * 864e5).toISOString().slice(0, 10);
    const end = new Date(Date.parse(since) - 864e5).toISOString().slice(0, 10);
    queries.push(
      { sql: `SELECT COALESCE(SUM(visitors), 0) AS visitors, COALESCE(SUM(back), 0) AS back FROM ${DAYS}`, args: days(before, end) },
      { sql: `SELECT COALESCE(SUM(visitors), 0) AS visitors, MIN(day) AS first FROM ${DAYS}`, args: days("", today) },
      { sql: `SELECT hour, COUNT(*) AS visitors, SUM(is_return) AS back FROM visits
              WHERE day = ? AND hour IS NOT NULL GROUP BY hour`, args: [since === until ? since : ""] },
    );
  }

  const results = await db.batch(queries, "read");
  const body = { daily: results[0].rows };
  if (queries.length > (compare ? 4 : 1)) body[field] = results[1].rows;
  if (compare) {
    const [prev, all, hourly] = results.slice(-3);
    const first = all.rows[0].first;
    body.allTime = all.rows[0].visitors;
    body.prev = first && first <= new Date(Date.parse(since) - length * 864e5).toISOString().slice(0, 10) ? prev.rows[0] : null;
    body.hourly = hourly.rows;
  }
  seen.set(url.search, { at: Date.now(), body });
  return json(body);
}
```

## 3. Edits (apply in order, after step 2)

### `worker/api.js`

**Find**
```js
    { sql: "SELECT COUNT(*) AS n FROM visits WHERE day >= ? AND day <= ?", args: [since, until] },
```
**Replace with**
```js
    { sql: `SELECT COALESCE(SUM(visitors), 0) AS n FROM ${DAYS}`, args: [since, until, today, since <= today && until >= today ? today : ""] },
```

**Find**
```js
    ...cols.map(by),
  ], "read");
```
**Replace with**
```js
    { sql: "SELECT CAST(substr(at, 12, 2) AS INTEGER) AS hour, COUNT(*) AS n FROM installs WHERE day = ? GROUP BY hour", args: [since === until ? since : ""] },
    ...cols.map(by),
  ], "read");
```

**Find**
```js
const [totals, daily, visits, recent, ...groups]
```
**Replace with**
```js
const [totals, daily, visits, recent, hourly, ...groups]
```

**Find**
```js
daily: daily.rows, visits: visits.rows[0].n,
```
**Replace with**
```js
daily: daily.rows, hourly: hourly.rows, visits: visits.rows[0].n,
```

**Find**
```js
const { since, until, today } = dates(url);
  const by
```
**Replace with**
```js
const { since, until, today } = dates(url);
  await saveFinishedDays(db, today);
  const by
```

### `admin/src/pages/VisitorsPage.tsx`

**Find**
```tsx
md:grid-cols-3">
```
**Replace with**
```tsx
md:grid-cols-4">
```

**Find**
```tsx
<StatCard label="Total visitors" value={total} prev={prev?.visitors ?? 0} />
```
**Replace with**
```tsx
<StatCard label="All time" value={data.allTime} />
            <StatCard label={label} value={total} prev={prev?.visitors ?? 0} />
```

### `admin/src/pages/InstallsPage.tsx`

**Find**
```tsx
    .map((day) => ({ day, n: data?.daily.find((d: any) => d.day === day)?.n || 0 }));
```
**Replace with**
```tsx
    .map((day) => ({ day, n: data?.daily.find((d: any) => d.day === day)?.n || 0 }));
  // One day is drawn hour by hour (UTC)
  const last = to === new Date().toISOString().slice(0, 10) ? new Date().getUTCHours() + 1 : 24;
  const hours = Array.from({ length: last }, (_, h) => ({
    day: `${String(h).padStart(2, '0')}:00`, n: data?.hourly?.find((x: any) => x.hour === h)?.n || 0,
  }));
```

**Find**
```tsx
md:grid-cols-4">
```
**Replace with**
```tsx
md:grid-cols-3">
```

**Find**
```tsx
            <StatCard label="Today" value={data.today} />
```
**Delete it.**

**Find**
```tsx
data={series} field="n"
```
**Replace with**
```tsx
data={from === to ? hours : series} field="n"
```

### `admin/src/components/ReportPage.tsx`

**Find**
```tsx
`visitors?${query}`
```
**Replace with**
```tsx
`visitors?${query}&field=${field}`
```

**Find**
```tsx
const nice = (n: string) => (n || 'unknown').replace(/_/g, ' ').replace(/^./, (c) => c.toUpperCase());
```
**Replace with**
```tsx
const NAMES: Record<string, string> = { ios: 'iOS', macos: 'macOS', chromeos: 'ChromeOS' };
const nice = (n: string) => NAMES[n] || (n || 'unknown').replace(/_/g, ' ').replace(/^./, (c) => c.toUpperCase());
```

**Find**
```tsx
<StatCard label="Visitors" value={total} />
```
**Replace with**
```tsx
<StatCard label={`Visitors · ${period}`} value={total} />
```

**Find**
```tsx
{nice(k)} · {n.toLocaleString()}
```
**Replace with**
```tsx
{nice(k)} · {short(n)}
```

### `admin/src/pages/reports/ReferrersPage.tsx`

**Find**
```tsx
const group = (s: string) =>
  s === 'direct' ? 'direct'
  : /^(google|bing|duckduckgo|yahoo)$/.test(s) ? 'search'
  : /^(facebook|instagram|x|youtube|tiktok|whatsapp|telegram|reddit|linkedin)$/.test(s) ? 'social'
  : 'other';
```
**Delete it.**

**Find**
```tsx
 group={group}
```
**Delete it.**

### `admin/src/components/ui.tsx`

**Find**
```tsx
innerRadius={half ? 85 : 130} outerRadius={half ? 130 : 100}
```
**Replace with**
```tsx
innerRadius={half ? 85 : 60} outerRadius={half ? 130 : 100}
```

### `admin/src/components/Brand.tsx`

**Find**
```tsx
onError={() => setFailed(host)}
```
**Replace with**
```tsx
onError={() => setFailed(host)} onLoad={(e) => e.currentTarget.naturalWidth < 8 && setFailed(host)}
```

## 4. Run in this order
```bash
node --check worker/api.js
npm --prefix admin run build
npm run migrate        # creates the two new tables; do this BEFORE deploying
npx wrangler deploy
```
`npm run migrate` needs the Turso URL and token in `.dev.vars`. If it fails, do not deploy.
Never commit `.dev.vars`.

## 5. Check on the live Admin
1. Dashboard shows All time, Today, New, Returning.
2. Pick Yesterday: the second card says Yesterday, and All time does not change.
3. Countries, Cities, Devices, Browsers, OS, Referrers: pick Yesterday, then Last 7 days.
   The first card's title and number must change. If not, report what DevTools > Network
   shows for the `/api/admin/visitors` request (URL and status).
4. Referrers shows a chart and lists real sites, with no "Other" group.
5. App Installs has three cards and an hourly chart for a single day.
