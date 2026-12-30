# Admin UI upgrade: Turso-style Dashboard, report pages, maps and hourly view

## Rules
- Create or replace exactly the files below and copy the code as written.
- Do not change `lib/api.ts`, and keep `components/report.tsx` (its `useData` is used).
- Never edit `vidadmins/` by hand. The build regenerates it.
- If an edit in section 4 is already present, skip it.

## 1. Install packages
```bash
npm --prefix admin install d3-geo topojson-client world-atlas i18n-iso-countries simple-icons
npm --prefix admin install -D @types/d3-geo @types/topojson-client
```

## 2. Components (create or replace)
### `admin/src/components/ui.tsx`
```tsx
import { useEffect, useState, type ReactNode } from 'react';
import { ResponsiveContainer, AreaChart, Area, CartesianGrid, XAxis, YAxis, Tooltip, PieChart, Pie, Cell, Treemap } from 'recharts';

export type Row = { name: string; n: number };
export const COLORS = ['#FF2B55', '#3B82F6', '#10B981', '#F59E0B', '#8B5CF6', '#06B6D4', '#52525B'];
const tip = { contentStyle: { background: '#18181B', border: '1px solid #2A2A30', borderRadius: 8 }, itemStyle: { color: '#E4E4E7' }, labelStyle: { color: '#8B8B94' } };
export const RANGES: [number, string][] = [[1, 'Today'], [7, 'Last 7 days'], [30, 'Last 30 days'], [90, 'Last 90 days']];
export const rangeName = (d: number) => RANGES.find((r) => r[0] === d)![1];

export function Range({ days, set }: { days: number; set: (d: number) => void }) {
  return (
    <select aria-label="Time range" value={days} onChange={(e) => set(Number(e.target.value))}
      className="bg-[#18181B] border border-[#2A2A30] rounded-[8px] px-3 py-2 text-[13px] text-white">
      {RANGES.map(([v, l]) => <option key={v} value={v}>{l}</option>)}
    </select>
  );
}

export const Panel = ({ title, sub, children }: { title: string; sub?: string; children: ReactNode }) => (
  <section className="min-w-0 rounded-[12px] border border-[#2A2A30] bg-[#18181B] p-4">
    <h2 className="text-white text-[14px] font-bold">{title}</h2>
    {sub && <p className="text-[#8B8B94] text-[12px]">{sub}</p>}
    <div className="mt-3">{children}</div>
  </section>
);

export const Skeleton = () => <div className="h-[220px] rounded-[12px] bg-white/5 animate-pulse" />;

function useCountUp(to: number) {
  const [v, set] = useState(0);
  useEffect(() => {
    if (matchMedia('(prefers-reduced-motion: reduce)').matches) return set(to);
    let frame = 0;
    const start = performance.now();
    const step = (t: number) => {
      const p = Math.max(0, Math.min((t - start) / 600, 1));
      set(Math.round(to * p));
      if (p < 1) frame = requestAnimationFrame(step);
    };
    frame = requestAnimationFrame(step);
    return () => cancelAnimationFrame(frame);
  }, [to]);
  return v;
}

export function StatCard({ label, value, prev }: { label: string; value: number; prev?: number }) {
  const shown = useCountUp(value);
  const change = prev ? Math.round(((value - prev) / prev) * 100) : null;
  return (
    <Panel title={label}>
      <div className="text-white text-[28px] font-extrabold">{shown.toLocaleString()}</div>
      {prev !== undefined && (
        <p className={`text-[12px] ${change === null ? 'text-[#8B8B94]' : change >= 0 ? 'text-[#10B981]' : 'text-[#FF2B55]'}`}>
          {change === null ? 'No earlier data' : `${change >= 0 ? '▲' : '▼'} ${Math.abs(change)}% vs previous period`}
        </p>
      )}
    </Panel>
  );
}

export function AreaPanel({ title, sub, data, field, color }: { title: string; sub: string; data: any[]; field: string; color: string }) {
  return (
    <Panel title={title} sub={sub}>
      <ResponsiveContainer width="100%" height={220}>
        <AreaChart data={data} margin={{ left: -20, right: 8, top: 8 }}>
          <CartesianGrid stroke="#2E2E35" strokeDasharray="4 4" vertical={false} />
          <XAxis dataKey="day" tickFormatter={(d) => (d.length === 10 ? d.slice(5) : d)} stroke="#8B8B94" fontSize={11} minTickGap={24} />
          <YAxis allowDecimals={false} stroke="#8B8B94" fontSize={11} />
          <Tooltip {...tip} />
          <Area type="monotone" dataKey={field} name={title} stroke={color} strokeWidth={2} fill={color} fillOpacity={0.18} dot={data.length < 8} />
        </AreaChart>
      </ResponsiveContainer>
    </Panel>
  );
}

type ChartProps = { rows: Row[]; active: string; setActive: (n: string) => void; label: (n: string) => string };

export function Donut({ rows, active, setActive, label, half }: ChartProps & { half?: boolean }) {
  return (
    <ResponsiveContainer width="100%" height={half ? 160 : 240}>
      <PieChart>
        <Pie data={rows.map((r) => ({ ...r, name: label(r.name), id: r.name }))} dataKey="n" nameKey="name"
          innerRadius={half ? 85 : 65} outerRadius={half ? 130 : 100} stroke="none"
          startAngle={half ? 180 : 90} endAngle={half ? 0 : -270} cy={half ? '90%' : '50%'}>
          {rows.map((r, i) => (
            <Cell key={r.name} fill={COLORS[i % COLORS.length]} fillOpacity={!active || active === r.name ? 1 : 0.3}
              onMouseEnter={() => setActive(r.name)} onMouseLeave={() => setActive('')} />
          ))}
        </Pie>
        <Tooltip {...tip} />
      </PieChart>
    </ResponsiveContainer>
  );
}

export function Tree({ rows, label }: ChartProps) {
  return (
    <ResponsiveContainer width="100%" height={260}>
      <Treemap data={rows.map((r, i) => ({ name: label(r.name), n: r.n, fill: COLORS[i % COLORS.length] }))} dataKey="n" stroke="#18181B">
        <Tooltip {...tip} />
      </Treemap>
    </ResponsiveContainer>
  );
}

export function RankTable({ rows, total, label, cell, active, setActive, file }: ChartProps & { total: number; cell: (n: string) => ReactNode; file: string }) {
  const [q, setQ] = useState('');
  const [asc, setAsc] = useState(false);
  const shown = rows.filter((r) => label(r.name).toLowerCase().includes(q.toLowerCase())).sort((a, b) => (asc ? a.n - b.n : b.n - a.n));
  const download = () => {
    // Quote every name and defuse spreadsheet formulas, because names come from visitors
    const safe = (s: string) => `"${s.replace(/^[=+\-@]/, "'$&").replace(/"/g, '""')}"`;
    const a = document.createElement('a');
    a.href = URL.createObjectURL(new Blob([['name,visitors', ...shown.map((r) => `${safe(label(r.name))},${r.n}`)].join('\n')], { type: 'text/csv' }));
    a.download = `${file}.csv`;
    a.click();
    URL.revokeObjectURL(a.href);
  };
  const btn = 'bg-[#0E0E10] border border-[#2A2A30] rounded-[8px] px-3 py-2 text-[13px] text-white';
  return (
    <div>
      <div className="flex flex-wrap gap-2 mb-2">
        <input aria-label="Search" placeholder="Search" value={q} onChange={(e) => setQ(e.target.value)} className={`${btn} flex-1 min-w-0`} />
        <button className={btn} onClick={() => setAsc(!asc)}>Sort {asc ? '↑' : '↓'}</button>
        <button className={btn} onClick={download}>CSV</button>
      </div>
      {!shown.length && <p className="text-[#8B8B94] text-[13px]">No matches.</p>}
      <ul>
        {shown.map((r) => {
          const share = total ? Math.round((r.n / total) * 100) : 0;
          return (
            <li key={r.name} onMouseEnter={() => setActive(r.name)} onMouseLeave={() => setActive('')}
              className={`rounded-[8px] p-2 text-[13px] text-[#E4E4E7] ${active === r.name ? 'bg-white/5' : ''}`}>
              <div className="flex justify-between gap-3"><span className="truncate">{cell(r.name)}</span><span className="shrink-0">{r.n.toLocaleString()} · {share}%</span></div>
              <div className="h-[5px] mt-1 rounded bg-white/10"><div className="h-full rounded bg-[#FF2B55]" style={{ width: `${share}%` }} /></div>
            </li>
          );
        })}
      </ul>
    </div>
  );
}
```

### `admin/src/components/ReportPage.tsx`
```tsx
import { useState, type ReactNode } from 'react';
import { Monitor, Smartphone, Tablet } from 'lucide-react';
import { useData } from './report';
import { WorldMap } from './WorldMap';
import { Donut, Tree, Panel, Range, RankTable, Skeleton, StatCard, rangeName, type Row } from './ui';

type Kind = 'donut' | 'half' | 'tree' | 'podium' | 'tiles';
type Props = { title: string; field: string; kind: Kind; label?: (n: string) => string; cell?: (n: string) => ReactNode; group?: (n: string) => string };

const nice = (n: string) => (n || 'unknown').replace(/_/g, ' ').replace(/^./, (c) => c.toUpperCase());
const ICONS: Record<string, typeof Monitor> = { mobile: Smartphone, tablet: Tablet, desktop: Monitor };

export default function ReportPage({ title, field, kind, label = nice, cell, group }: Props) {
  const [days, setDays] = useState(30);
  const [active, setActive] = useState('');
  const { data, error } = useData<any>(`visitors?days=${days}`);

  const total: number = data?.daily.reduce((s: number, d: any) => s + d.visitors, 0) ?? 0;
  let rows: Row[] = [...(data?.[field] || [])].sort((a: Row, b: Row) => b.n - a.n);
  const raw = rows;
  if (group) {
    const sums: Record<string, number> = {};
    rows.forEach((r) => (sums[group(r.name)] = (sums[group(r.name)] || 0) + r.n));
    rows = Object.entries(sums).map(([name, n]) => ({ name, n })).sort((a, b) => b.n - a.n);
  }
  const rest = total - rows.slice(0, 6).reduce((s, r) => s + r.n, 0);
  const slices = rest > 0 ? [...rows.slice(0, 6), { name: 'Others', n: rest }] : rows.slice(0, 6);
  const name = (n: string) => (n === 'Others' ? n : label(n));
  const pct = (n: number) => (total ? Math.round((n / total) * 100) : 0);
  const chart = { rows: slices, active, setActive, label: name };
  const mobile = rows.filter((r) => r.name === 'android' || r.name === 'ios').reduce((s, r) => s + r.n, 0);

  return (
    <div className="grid gap-4">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <h1 className="text-white text-[22px] font-extrabold">{title}</h1>
        <Range days={days} set={setDays} />
      </div>
      {error && <p className="text-[#FF2B55] text-[13px]">Could not load: {error}</p>}
      {!data ? (!error && <Skeleton />) : !rows.length ? (
        <Panel title="No visitors yet" sub={rangeName(days)}><p className="text-[#8B8B94] text-[13px]">Try a longer time range.</p></Panel>
      ) : (
        <>
          <p className="rounded-[10px] bg-[#FF2B55]/10 p-3 text-[13px] text-white">{label(rows[0].name)} leads with {pct(rows[0].n)}% of your visitors.</p>
          <div className="grid gap-4 md:grid-cols-3">
            <StatCard label="Visitors" value={total} />
            <StatCard label={rows.length === 20 ? 'Listed (top 20)' : 'Listed'} value={rows.length} />
            <StatCard label="Leader's visitors" value={rows[0].n} />
          </div>
          {(field === 'countries' || field === 'cities') && (
            <Panel title="Map" sub={rangeName(days)}>
              <WorldMap rows={raw} cities={field === 'cities'} label={label} />
            </Panel>
          )}
          <div className="grid gap-4 lg:grid-cols-2">
            <Panel title="Breakdown" sub={rangeName(days)}>
              {kind === 'donut' && <Donut {...chart} />}
              {kind === 'tree' && <Tree {...chart} />}
              {kind === 'half' && (
                <>
                  <Donut {...chart} half />
                  <p className="text-center text-[13px] text-[#E4E4E7]">Mobile (Android, iOS) {pct(mobile)}% · Desktop and other {100 - pct(mobile)}%</p>
                </>
              )}
              {kind === 'podium' && (
                <div className="flex items-end gap-2 text-center text-[13px] text-white">
                  {[1, 0, 2].filter((i) => rows[i]).map((i) => (
                    <div key={i} className="flex-1 min-w-0">
                      <p className="truncate">{label(rows[i].name)}</p>
                      <div className="mt-1 rounded-t-[8px] bg-[#FF2B55] flex items-center justify-center font-bold" style={{ height: [160, 120, 90][i], opacity: [1, 0.75, 0.55][i] }}>#{i + 1}</div>
                      <p className="mt-1">{rows[i].n.toLocaleString()}</p>
                    </div>
                  ))}
                </div>
              )}
              {kind === 'tiles' && (
                <div className="grid grid-cols-3 gap-2 text-center text-white">
                  {['mobile', 'tablet', 'desktop'].map((k) => {
                    const Icon = ICONS[k];
                    const n = rows.find((r) => r.name === k)?.n || 0;
                    return (
                      <div key={k} className="rounded-[10px] border border-[#2A2A30] py-6">
                        <Icon className="mx-auto text-[#FF2B55]" size={32} />
                        <p className="mt-2 text-[24px] font-extrabold">{pct(n)}%</p>
                        <p className="text-[12px] text-[#8B8B94]">{nice(k)} · {n.toLocaleString()}</p>
                      </div>
                    );
                  })}
                </div>
              )}
            </Panel>
            <Panel title="Ranking" sub={rangeName(days)}>
              <RankTable rows={group ? raw : rows} total={total} label={label} cell={cell || label} active={active} setActive={setActive} file={title} />
            </Panel>
          </div>
        </>
      )}
    </div>
  );
}
```

### `admin/src/components/Brand.tsx`
```tsx
import {
  siAndroid, siApple, siDuckduckgo, siFacebook, siFirefox, siGoogle, siGooglechrome, siInstagram, siLinux, siOpera,
  siReddit, siSafari, siSamsung, siTelegram, siTiktok, siWhatsapp, siX, siYoutube,
} from 'simple-icons';

const ICONS: Record<string, { path: string; hex: string }> = {
  google: siGoogle, duckduckgo: siDuckduckgo, facebook: siFacebook, facebook_app: siFacebook, instagram: siInstagram,
  instagram_app: siInstagram, x: siX, youtube: siYoutube, tiktok: siTiktok, tiktok_app: siTiktok, whatsapp: siWhatsapp,
  telegram: siTelegram, reddit: siReddit, chrome: siGooglechrome, safari: siSafari, firefox: siFirefox, opera: siOpera,
  samsung: siSamsung, android: siAndroid, ios: siApple, macos: siApple, linux: siLinux,
};

export function Brand({ name }: { name: string }) {
  const icon = ICONS[name];
  const text = (name || 'unknown').replace(/_/g, ' ').replace(/^./, (c) => c.toUpperCase());
  // Near-black logos would vanish on the dark background
  const color = icon && parseInt(icon.hex, 16) > 0x333333 ? `#${icon.hex}` : '#fff';
  return (
    <span className="inline-flex items-center gap-2">
      {icon ? (
        <svg viewBox="0 0 24 24" width="14" height="14" fill={color} aria-hidden="true"><path d={icon.path} /></svg>
      ) : (
        <span className="w-[14px] text-center text-[11px] text-[#8B8B94]">{text[0]}</span>
      )}
      {text}
    </span>
  );
}
```

### `admin/src/components/WorldMap.tsx`
```tsx
import { geoNaturalEarth1, geoPath } from 'd3-geo';
import { feature } from 'topojson-client';
import iso from 'i18n-iso-countries';
import world from 'world-atlas/countries-110m.json';

const shapes = (feature(world as any, (world as any).objects.countries) as any).features;
const projection = geoNaturalEarth1().fitSize([800, 420], { type: 'Sphere' });
const path = geoPath(projection);

type Point = { name: string; n: number; lat?: number | null; lon?: number | null };

export function WorldMap({ rows, cities, label }: { rows: Point[]; cities?: boolean; label: (n: string) => string }) {
  const max = Math.max(1, ...rows.map((r) => r.n));
  const byId = new Map(cities ? [] : rows.map((r) => [iso.alpha2ToNumeric(r.name), r]));
  return (
    <svg viewBox="0 0 800 420" className="w-full" role="img" aria-label="World map of visitors">
      {shapes.map((s: any, i: number) => {
        const row = byId.get(s.id);
        return (
          <path key={i} d={path(s) || ''} stroke="#18181B" strokeWidth={0.5}
            fill={row ? '#FF2B55' : '#2A2A30'} fillOpacity={row ? 0.25 + 0.75 * Math.sqrt(row.n / max) : 1}>
            {row && <title>{`${label(row.name)}: ${row.n.toLocaleString()}`}</title>}
          </path>
        );
      })}
      {cities && rows.filter((r) => r.name && r.lat != null && r.lon != null).map((r) => {
        const [x, y] = projection([r.lon!, r.lat!])!;
        return (
          <circle key={r.name} cx={x} cy={y} r={3 + 14 * Math.sqrt(r.n / max)} fill="#FF2B55" fillOpacity={0.6}>
            <title>{`${r.name}: ${r.n.toLocaleString()}`}</title>
          </circle>
        );
      })}
    </svg>
  );
}
```

## 3. Pages (replace)
### `admin/src/pages/VisitorsPage.tsx`
```tsx
import { useState } from 'react';
import { useData } from '../components/report';
import { AreaPanel, Range, Skeleton, StatCard, rangeName } from '../components/ui';

const dayAgo = (n: number) => new Date(Date.now() - n * 864e5).toISOString().slice(0, 10);

export default function VisitorsPage() {
  const [days, setDays] = useState(30);
  const { data, error } = useData<any>(`visitors?days=${days}&compare=1`);

  const now: { day: string; visitors: number; back: number }[] = data?.daily || [];
  const sum = (k: 'visitors' | 'back') => now.reduce((s, d) => s + d[k], 0);

  // Fill quiet days with zero, starting from the first day that has data
  const first = now.map((d) => d.day).sort()[0];
  const series = Array.from({ length: days }, (_, i) => dayAgo(days - 1 - i))
    .filter((day) => first && day >= first)
    .map((day) => {
      const d = now.find((x) => x.day === day);
      const visitors = d?.visitors || 0;
      const returning = d?.back || 0;
      return { day, visitors, returning, fresh: visitors - returning };
    });

  // Today is drawn hour by hour (UTC). Visits saved before this update have no hour
  const hours = Array.from({ length: new Date().getUTCHours() + 1 }, (_, h) => {
    const d = data?.hourly?.find((x: any) => x.hour === h);
    const visitors = d?.visitors || 0;
    const returning = d?.back || 0;
    return { day: `${String(h).padStart(2, '0')}:00`, visitors, returning, fresh: visitors - returning };
  });
  const points = days === 1 ? hours : series;

  const sub = days === 1 ? 'Today by hour (UTC)' : rangeName(days);
  const total = sum('visitors');
  const back = sum('back');
  const prev = data?.prev;

  return (
    <div className="grid gap-4">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <h1 className="text-white text-[22px] font-extrabold">Dashboard</h1>
        <Range days={days} set={setDays} />
      </div>
      {error && <p className="text-[#FF2B55] text-[13px]">Could not load: {error}</p>}
      {!data ? (!error && <Skeleton />) : (
        <>
          <div className="grid gap-4 md:grid-cols-3">
            <StatCard label="Total visitors" value={total} prev={prev?.visitors ?? 0} />
            <StatCard label="New" value={total - back} prev={prev ? prev.visitors - prev.back : 0} />
            <StatCard label="Returning" value={back} prev={prev?.back ?? 0} />
          </div>
          <AreaPanel title="Visitors over time" sub={sub} data={points} field="visitors" color="#3B82F6" />
          <div className="grid gap-4 lg:grid-cols-2">
            <AreaPanel title="New visitors" sub={sub} data={points} field="fresh" color="#10B981" />
            <AreaPanel title="Returning visitors" sub={sub} data={points} field="returning" color="#FF2B55" />
          </div>
        </>
      )}
    </div>
  );
}
```

### `admin/src/pages/reports/CountriesPage.tsx`
```tsx
import ReportPage from '../../components/ReportPage';
import { Country, countryName } from '../../components/Flag';

export default function CountriesPage() {
  return <ReportPage title="Countries" field="countries" kind="donut" label={countryName} cell={(c) => <Country code={c} />} />;
}
```

### `admin/src/pages/reports/CitiesPage.tsx`
```tsx
import ReportPage from '../../components/ReportPage';

export default function CitiesPage() {
  return <ReportPage title="Cities" field="cities" kind="podium" />;
}
```

### `admin/src/pages/reports/ReferrersPage.tsx`
```tsx
import ReportPage from '../../components/ReportPage';
import { Brand } from '../../components/Brand';

const group = (s: string) =>
  s === 'direct' ? 'direct'
  : /^(google|bing|duckduckgo|yahoo)$/.test(s) ? 'search'
  : /^(facebook|instagram|x|youtube|tiktok|whatsapp|telegram|reddit|linkedin)$/.test(s) ? 'social'
  : 'other';

export default function ReferrersPage() {
  return <ReportPage cell={(n) => <Brand name={n} />} title="Referrers" field="sources" kind="donut" group={group} />;
}
```

### `admin/src/pages/reports/DevicesPage.tsx`
```tsx
import ReportPage from '../../components/ReportPage';

export default function DevicesPage() {
  return <ReportPage title="Devices" field="devices" kind="tiles" />;
}
```

### `admin/src/pages/reports/BrowsersPage.tsx`
```tsx
import ReportPage from '../../components/ReportPage';
import { Brand } from '../../components/Brand';

export default function BrowsersPage() {
  return <ReportPage cell={(n) => <Brand name={n} />} title="Browsers" field="browsers" kind="tree" />;
}
```

### `admin/src/pages/reports/OsPage.tsx`
```tsx
import ReportPage from '../../components/ReportPage';
import { Brand } from '../../components/Brand';

export default function OsPage() {
  return <ReportPage cell={(n) => <Brand name={n} />} title="Operating Systems" field="os" kind="half" />;
}
```

## 4. Database and worker
### Create `db/migrations/901_visit_hour_geo.sql`
```sql
ALTER TABLE visits ADD COLUMN hour INTEGER;
ALTER TABLE visits ADD COLUMN lat REAL;
ALTER TABLE visits ADD COLUMN lon REAL;
```

### Edit `worker/analytics.js`
Find:
```
referrer, device, browser, os)
```
Replace with:
```
referrer, device, browser, os, hour, lat, lon)
```

### Edit `worker/analytics.js`
Find:
```
VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`
```
Replace with:
```
VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`
```

### Edit `worker/analytics.js`
Find:
```
host === own ? "" : host, agent.device, agent.browser, agent.os],
```
Replace with:
```
host === own ? "" : host, agent.device, agent.browser, agent.os,
      new Date().getUTCHours(), coord(request.cf?.latitude), coord(request.cf?.longitude)],
```

### Edit `worker/analytics.js`
Find:
```
/* ---------- POST /api/hit ---------- */
```
Replace with:
```
// City-level position, rounded to about 11 km
const coord = (v) => (v && Number.isFinite(Number(v)) ? Math.round(Number(v) * 10) / 10 : null);

/* ---------- POST /api/hit ---------- */
```

### Edit `worker/api.js`
Find:
```
// Everything the admin Visitors page shows
async function visitors(db, url) {
```
Replace with:
```
// Repeat requests within a minute are served from memory, so they read no rows
const seen = new Map();

// Everything the admin Visitors page shows
async function visitors(db, url) {
  const hit = seen.get(url.search);
  if (hit && Date.now() - hit.at < 60_000) return json(hit.body);
```

### Edit `worker/api.js`
Find:
```
    const colName = colMap[col];
    return {
      sql: `SELECT ${colName} AS name, COUNT(*) AS n FROM visits WHERE day >= ? GROUP BY ${colName} ORDER BY n DESC LIMIT 20`,
```
Replace with:
```
    const colName = colMap[col];
    const extra = col === "cities" ? ", AVG(lat) AS lat, AVG(lon) AS lon" : "";
    const limit = col === "countries" ? 250 : 20;
    return {
      sql: `SELECT ${colName} AS name, COUNT(*) AS n${extra} FROM visits WHERE day >= ? GROUP BY ${colName} ORDER BY n DESC LIMIT ${limit}`,
```

### Edit `worker/api.js`
Find:
```
  return json({ daily: daily.rows, ...Object.fromEntries(names.map((n, i) => [n, rest[i].rows])) });
```
Replace with:
```
  const body = { daily: daily.rows, ...Object.fromEntries(names.map((n, i) => [n, rest[i].rows])) };

  // Only the Dashboard asks for this: one total for the previous period, not every breakdown again
  if (url.searchParams.has("compare")) {
    const before = new Date(Date.now() - (days * 2 - 1) * 864e5).toISOString().slice(0, 10);
    const [prev, first, hourly] = await db.batch([
      { sql: `SELECT COUNT(*) AS visitors, COALESCE(SUM(is_return), 0) AS back FROM visits WHERE day >= ? AND day < ?`, args: [before, since] },
      "SELECT MIN(day) AS day FROM visits",
      { sql: `SELECT hour, COUNT(*) AS visitors, SUM(is_return) AS back FROM visits
              WHERE day = ? AND hour IS NOT NULL GROUP BY hour`, args: [new Date().toISOString().slice(0, 10)] },
    ], "read");
    body.prev = first.rows[0].day && first.rows[0].day <= before ? prev.rows[0] : null;
    body.hourly = hourly.rows;
  }
  seen.set(url.search, { at: Date.now(), body });
  return json(body);
```

## 5. Migrate, build, deploy (in this order)
Run the migration BEFORE deploying, or new visits will not be saved. It reads the Turso details in `.dev.vars`.
```bash
npm run migrate
npm --prefix admin run build
git add db worker admin vidadmins
git commit -m "Upgrade admin UI"
git push
```
`npm --prefix admin run lint` already reports type errors in other files. Leave them; there must be none in the files above.

## Done when
- [ ] `901_visit_hour_geo.sql` is applied and the build ends with `built`
- [ ] Dashboard and all six report pages open with no console errors
- [ ] "Today" shows an hourly chart; Countries and Cities show maps; Browsers, OS and Referrers show logos
- [ ] Time-range menu, search, sort and CSV work, with no sideways scrolling on a phone
