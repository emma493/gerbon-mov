# Track app installs and show them in the admin

## Before you start
Apply `UI.md` first (this page uses `components/ui.tsx`). `app.md` and `download.md` are used if applied.

## Rules
- Make only the changes below. If an edit is already there, skip it.
- Never print or commit `.dev.vars`.

## 1. Database
### Create `db/migrations/902_installs.sql`
```sql
CREATE TABLE IF NOT EXISTS installs (
  id TEXT PRIMARY KEY,
  day TEXT NOT NULL,
  at TEXT NOT NULL,
  method TEXT, source TEXT, country TEXT, city TEXT,
  device TEXT, browser TEXT, os TEXT
);
CREATE INDEX IF NOT EXISTS installs_day ON installs (day);
```

## 2. Tracking script
### Create `install-track.js`
```js
// Records each app install once per browser
(function () {
  var busy = false;
  function get(k) { try { return localStorage.getItem(k); } catch (e) { return null; } }
  function set(k, v) { try { localStorage.setItem(k, v); } catch (e) {} }
  function newId() {
    var a = crypto.getRandomValues(new Uint8Array(20));
    return Array.from(a, function (b) { return (b % 36).toString(36); }).join("");
  }
  function send(method) {
    if (busy || get("gm_install_sent")) return;
    busy = true;
    var id = get("gm_install_id") || newId();
    set("gm_install_id", id);
    var card = Date.now() - Number(get("gm_install_card") || 0) < 864e5;
    var source = card ? "feed_card"
      : location.pathname.indexOf("/app") === 0 ? "app_page"
      : method === "first_open" ? "home_screen" : "website";
    fetch("/api/install", {
      method: "POST",
      keepalive: true,
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ id: id, method: method, source: source, tp: navigator.maxTouchPoints || 0 })
    }).then(function (r) {
      if (r.status === 204) set("gm_install_sent", "1");
    }).catch(function () {}).then(function () { busy = false; });
  }
  // Android and desktop Chrome, Edge and Samsung announce installs
  window.addEventListener("appinstalled", function () { send("installed"); });
  // iPhone, iPad and Mac Safari do not: count the first launch from the home screen
  if (window.matchMedia("(display-mode: standalone)").matches || navigator.standalone === true) send("first_open");
})();
```

Load it on the pages that can be installed from:
### Edit `index.html`
Find:
```
<script defer src="/visit.js"></script>
```
Replace with:
```
<script defer src="/visit.js"></script>
    <script defer src="/install-track.js"></script>
```

### Edit `app/index.html` (only if `app.md` was applied)
Add just before `</body>`:
```html
<script defer src="/install-track.js"></script>
```

### Edit `js/features/download-promo.js` (only if `download.md` was applied)
Find:
```js
    const prompt = window.__deferredInstallPrompt;
```
Add this line directly above it:
```js
    try { localStorage.setItem("gm_install_card", String(Date.now())); } catch (err) {}
```

## 3. Worker
### Edit `worker/analytics.js`
Find:
```
/* ---------- POST /api/hit ---------- */
```
Replace with:
```
/* ---------- POST /api/install ---------- */
export async function handleInstall(request, env, url) {
  const done = (status = 204) => new Response(null, { status });
  const origin = request.headers.get("Origin");
  const ua = request.headers.get("User-Agent") || "";
  if (env.ANALYTICS === "off" || request.method !== "POST" || origin !== url.origin || !ua || BOT.test(ua)) return done(403);
  const ip = request.headers.get("CF-Connecting-IP") || "";
  if (env.LIMITER && !(await env.LIMITER.limit({ key: "install:" + ip })).success) return done(429);
  const b = await request.json().catch(() => null);
  if (!b || !/^[a-z0-9]{16,40}$/.test(b.id || "")) return done(400);

  const agent = parseUA(ua, Math.min(Math.max(Number(b.tp) || 0, 0), 20));
  const at = new Date();
  await getDb(env).execute({
    // The same browser is only ever counted once
    sql: `INSERT OR IGNORE INTO installs (id, day, at, method, source, country, city, device, browser, os)
          VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
    args: [b.id, dayOf(at), at.toISOString(), key(b.method), key(b.source), countryOf(request),
      String(request.cf?.city || "").slice(0, 40), agent.device, agent.browser, agent.os],
  });
  return done();
}

/* ---------- POST /api/hit ---------- */
```

### Edit `worker.js`
Find:
```
import { handleCountry, handleHit } from
```
Replace with:
```
import { handleCountry, handleHit, handleInstall } from
```

### Edit `worker.js`
Find:
```
        return await handleApi(request, env, ctx, url);
```
Replace with:
```
        if (url.pathname === "/api/install") return await handleInstall(request, env, url);
        return await handleApi(request, env, ctx, url);
```

### Edit `worker/api.js`
Find:
```
export async function handleApi(
```
Replace with:
```
// Everything the admin App Installs page shows
async function installs(db, url) {
  const days = Math.min(Math.max(Number(url.searchParams.get("days")) || 30, 1), 365);
  const today = new Date().toISOString().slice(0, 10);
  const since = new Date(Date.now() - (days - 1) * 864e5).toISOString().slice(0, 10);
  const by = (col) => ({
    sql: `SELECT ${col} AS name, COUNT(*) AS n FROM installs WHERE day >= ? GROUP BY ${col} ORDER BY n DESC LIMIT 10`,
    args: [since],
  });
  const cols = ["os", "device", "browser", "country", "source"];
  const [totals, daily, visits, recent, ...groups] = await db.batch([
    { sql: `SELECT COUNT(*) AS total, COALESCE(SUM(day >= ?), 0) AS range, COALESCE(SUM(day = ?), 0) AS today FROM installs`, args: [since, today] },
    { sql: "SELECT day, COUNT(*) AS n FROM installs WHERE day >= ? GROUP BY day", args: [since] },
    { sql: "SELECT COUNT(*) AS n FROM visits WHERE day >= ?", args: [since] },
    "SELECT at, method, source, country, city, os, browser FROM installs ORDER BY at DESC LIMIT 20",
    ...cols.map(by),
  ], "read");
  return json({
    ...totals.rows[0], daily: daily.rows, visits: visits.rows[0].n, recent: recent.rows,
    ...Object.fromEntries(cols.map((c, i) => [c, groups[i].rows])),
  });
}

export async function handleApi(
```

### Edit `worker/api.js`
Find:
```
  if (resource === "visitors" && method === "GET") return visitors(db, url);
```
Replace with:
```
  if (resource === "visitors" && method === "GET") return visitors(db, url);
  if (resource === "installs" && method === "GET") return installs(db, url);
```

## 4. Admin page
### Create `admin/src/pages/InstallsPage.tsx`
```tsx
import { useState } from 'react';
import { useData } from '../components/report';
import { Country } from '../components/Flag';
import { AreaPanel, Panel, Range, Skeleton, StatCard, rangeName } from '../components/ui';

const nice = (s: string) => (s || 'unknown').replace(/_/g, ' ').replace(/^./, (c) => c.toUpperCase());
const dayAgo = (n: number) => new Date(Date.now() - n * 864e5).toISOString().slice(0, 10);
const GROUPS = [['os', 'Operating system'], ['device', 'Device'], ['browser', 'Browser'], ['country', 'Country'], ['source', 'Installed from']];

export default function InstallsPage() {
  const [days, setDays] = useState(30);
  const { data, error } = useData<any>(`installs?days=${days}`);
  const series = Array.from({ length: days }, (_, i) => dayAgo(days - 1 - i))
    .map((day) => ({ day, n: data?.daily.find((d: any) => d.day === day)?.n || 0 }));

  return (
    <div className="grid gap-4">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <h1 className="text-white text-[22px] font-extrabold">App Installs</h1>
        <Range days={days} set={setDays} />
      </div>
      {error && <p className="text-[#FF2B55] text-[13px]">Could not load: {error}</p>}
      {!data ? (!error && <Skeleton />) : (
        <>
          <div className="grid gap-4 md:grid-cols-4">
            <StatCard label="All time" value={data.total} />
            <StatCard label={rangeName(days)} value={data.range} />
            <StatCard label="Today" value={data.today} />
            <Panel title="Per 100 daily visitors">
              <div className="text-white text-[28px] font-extrabold">{data.visits ? ((data.range / data.visits) * 100).toFixed(1) : '0'}</div>
            </Panel>
          </div>
          <AreaPanel title="Installs over time" sub={rangeName(days)} data={series} field="n" color="#FF2B55" />
          <div className="grid gap-4 md:grid-cols-2 lg:grid-cols-3">
            {GROUPS.map(([field, title]) => (
              <Panel key={field} title={title} sub={rangeName(days)}>
                {!data[field].length && <p className="text-[#8B8B94] text-[13px]">No installs yet.</p>}
                {data[field].map((r: { name: string; n: number }) => {
                  const share = data.range ? Math.round((r.n / data.range) * 100) : 0;
                  return (
                    <div key={r.name} className="py-1.5 text-[13px] text-[#E4E4E7]">
                      <div className="flex justify-between gap-2">
                        {field === 'country' ? <Country code={r.name} /> : <span>{nice(r.name)}</span>}
                        <span>{r.n} · {share}%</span>
                      </div>
                      <div className="h-[5px] mt-1 rounded bg-white/10"><div className="h-full rounded bg-[#FF2B55]" style={{ width: `${share}%` }} /></div>
                    </div>
                  );
                })}
              </Panel>
            ))}
          </div>
          <Panel title="Latest installs" sub="Newest first">
            <div className="overflow-x-auto">
              <table className="w-full text-[13px] text-[#E4E4E7] whitespace-nowrap">
                <thead className="text-[#8B8B94] text-left"><tr>{['Time (UTC)', 'Country', 'City', 'System', 'Browser', 'From'].map((h) => <th key={h} className="py-2 pr-4 font-normal">{h}</th>)}</tr></thead>
                <tbody>
                  {data.recent.map((r: any) => (
                    <tr key={r.at} className="border-t border-[#2A2A30]">
                      <td className="py-2 pr-4">{r.at.slice(0, 16).replace('T', ' ')}</td>
                      <td className="py-2 pr-4"><Country code={r.country} /></td>
                      <td className="py-2 pr-4">{r.city || '—'}</td>
                      <td className="py-2 pr-4">{nice(r.os)}</td>
                      <td className="py-2 pr-4">{nice(r.browser)}</td>
                      <td className="py-2 pr-4">{nice(r.source)}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </Panel>
        </>
      )}
    </div>
  );
}
```

### Edit `admin/src/nav.ts`
Find:
```
    { to: '/', label: 'Dashboard', icon: LayoutDashboard },
```
Replace with:
```
    { to: '/', label: 'Dashboard', icon: LayoutDashboard },
    { to: '/installs', label: 'App Installs', icon: Smartphone },
```

### Edit `admin/src/App.tsx`
Find:
```
// Analytics pages
```
Replace with:
```
// Analytics pages
const InstallsPage = lazy(() => import('./pages/InstallsPage'));
```

### Edit `admin/src/App.tsx`
Find:
```
<Route path="/countries"
```
Replace with:
```
<Route path="/installs" element={<InstallsPage />} />
                <Route path="/countries"
```

## 5. Migrate, build, deploy (in this order)
```bash
npm run migrate
npm run build
git add db install-track.js index.html app js worker.js worker admin vidadmins
git commit -m "Track app installs"
git push
```
If the migration fails, stop and do not push.

## Done when
- [ ] Migration shows `902_installs.sql` applied and the build succeeds
- [ ] Admin menu has **App Installs**, and the page opens
- [ ] Installing the app on an Android phone adds 1 within a moment (reload the page)
- [ ] Opening that installed app again adds nothing
