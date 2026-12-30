# Update: short numbers + new date picker (default: Today)

## Rules for opencode
- Make only the changes below. Keep CRLF line endings.
- Do not edit `vidadmins/` by hand (build output). No new npm packages and no database changes.
- Each **Find** block is exact. If one does not match, stop and report it.

## What changes
- Numbers show as `103`, `1.256K`, `126.636K`, `1.458M`, `1B`, `100T` (cut off, never rounded up). Hovering cards and lists shows the exact number. CSV downloads keep full numbers.
- Every Admin analytics page opens on **Today** (UTC, same as Ghana).
- New date picker: presets plus a calendar for From / To. The choice is shared by all pages and resets to Today on reload.
- A single day is charted by hour.

## Part 1: create these three files

### `admin/src/lib/format.ts`

```ts
const UNITS: [number, string][] = [[1e12, 'T'], [1e9, 'B'], [1e6, 'M'], [1e3, 'K']];

/** 103 → 103, 126636 → 126.636K, 1458000 → 1.458M. Cuts off, never rounds up. */
export function short(n: number): string {
  const unit = UNITS.find(([size]) => Math.abs(n) >= size);
  if (!unit) return String(n);
  return `${Math.trunc(n / (unit[0] / 1000)) / 1000}${unit[1]}`;
}

export const exact = (n: number) => n.toLocaleString('en-US');
```

### `admin/src/lib/dateRange.ts`

```ts
import { useSyncExternalStore } from 'react';

// Days are UTC (same as Ghana time), matching how visits are stored.
export const iso = (d: Date) => d.toISOString().slice(0, 10);
export const addDays = (day: string, n: number) => iso(new Date(Date.parse(day) + n * 864e5));
export const PRESETS = ['today', 'yesterday', '7', '30', '90'] as const;
export const LABELS: Record<string, string> = {
  today: 'Today', yesterday: 'Yesterday', '7': 'Last 7 days', '30': 'Last 30 days', '90': 'Last 90 days',
};

export type Choice = { preset: string; from?: string; to?: string };

export function resolve({ preset, from, to }: Choice) {
  const today = iso(new Date());
  if (preset === 'custom') return { from: from!, to: to! };
  if (preset === 'today') return { from: today, to: today };
  if (preset === 'yesterday') return { from: addDays(today, -1), to: addDays(today, -1) };
  return { from: addDays(today, 1 - Number(preset)), to: today };
}

export const pretty = (day: string) =>
  new Date(day).toLocaleDateString('en-GB', { day: 'numeric', month: 'short', year: 'numeric', timeZone: 'UTC' });

// Kept in memory only: shared by every page, back to Today on reload.
let choice: Choice = { preset: 'today' };
const listeners = new Set<() => void>();
export const setChoice = (next: Choice) => { choice = next; listeners.forEach((f) => f()); };

export function useRange() {
  const current = useSyncExternalStore((f) => { listeners.add(f); return () => { listeners.delete(f); }; }, () => choice);
  const { from, to } = resolve(current);
  const label = LABELS[current.preset] ?? (from === to ? pretty(from) : `${pretty(from)} – ${pretty(to)}`);
  return { preset: current.preset, from, to, label, query: `from=${from}&to=${to}` };
}
```

### `admin/src/components/DateRangePicker.tsx`

```tsx
import { useEffect, useRef, useState } from 'react';
import { CalendarDays, ChevronDown, ChevronLeft, ChevronRight } from 'lucide-react';
import { LABELS, PRESETS, iso, pretty, setChoice, useRange } from '../lib/dateRange';

const monthStart = (day: string) => `${day.slice(0, 7)}-01`;
const shiftMonth = (month: string, n: number) => {
  const d = new Date(month);
  d.setUTCMonth(d.getUTCMonth() + n);
  return iso(d);
};

export default function DateRangePicker() {
  const range = useRange();
  const today = iso(new Date());
  const [open, setOpen] = useState(false);
  const [from, setFrom] = useState(range.from);
  const [to, setTo] = useState(range.to); // '' while the second date is not picked
  const [month, setMonth] = useState(monthStart(range.to));
  const box = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (!open) return;
    const close = (e: Event) => {
      if (e instanceof KeyboardEvent ? e.key === 'Escape' : !box.current?.contains(e.target as Node)) setOpen(false);
    };
    document.addEventListener('pointerdown', close);
    document.addEventListener('keydown', close);
    return () => { document.removeEventListener('pointerdown', close); document.removeEventListener('keydown', close); };
  }, [open]);

  const toggle = () => {
    setFrom(range.from); setTo(range.to); setMonth(monthStart(range.to)); setOpen(!open);
  };
  const pickDay = (day: string) => {
    if (to || day < from) { setFrom(day); setTo(''); } else setTo(day);
  };
  const pickPreset = (preset: string) => { setChoice({ preset }); setOpen(false); };

  const first = new Date(month);
  const blanks = (first.getUTCDay() + 6) % 7; // week starts Monday
  const count = new Date(Date.UTC(first.getUTCFullYear(), first.getUTCMonth() + 1, 0)).getUTCDate();
  const days = Array.from({ length: count }, (_, i) => `${month.slice(0, 8)}${String(i + 1).padStart(2, '0')}`);
  const arrow = 'p-2 rounded-[8px] text-[#E4E4E7] hover:bg-white/10 disabled:opacity-30';

  return (
    <div ref={box} className="relative">
      <button type="button" onClick={toggle} aria-expanded={open}
        className="flex items-center gap-2 rounded-[10px] border border-[#2A2A30] bg-[#18181B] px-3.5 py-2.5 text-[13px] font-bold text-white hover:border-[#FF2B55]/60">
        <CalendarDays size={16} className="text-[#FF2B55]" />
        {range.label}
        <ChevronDown size={14} className="text-[#8B8B94]" />
      </button>

      {open && (
        <div role="dialog" aria-label="Choose dates"
          className="fixed inset-x-3 bottom-3 z-[60] max-h-[85dvh] overflow-y-auto rounded-[16px] border border-[#2A2A30] bg-[#18181B] shadow-2xl sm:absolute sm:inset-auto sm:right-0 sm:top-full sm:mt-2 sm:flex sm:w-[440px]">
          <div className="flex flex-wrap gap-1 border-b border-[#2A2A30] p-2 sm:w-[140px] sm:flex-col sm:flex-nowrap sm:border-b-0 sm:border-r">
            {PRESETS.map((p) => (
              <button key={p} type="button" onClick={() => pickPreset(p)}
                className={`rounded-[8px] px-3 py-2 text-left text-[13px] font-semibold ${range.preset === p ? 'bg-[#FF2B55] text-white' : 'text-[#A1A2A7] hover:bg-white/5'}`}>
                {LABELS[p]}
              </button>
            ))}
          </div>

          <div className="flex-1 p-3">
            <div className="flex items-center justify-between">
              <button type="button" aria-label="Previous month" className={arrow} onClick={() => setMonth(shiftMonth(month, -1))}><ChevronLeft size={16} /></button>
              <p className="text-[13px] font-bold text-white">{first.toLocaleDateString('en-GB', { month: 'long', year: 'numeric', timeZone: 'UTC' })}</p>
              <button type="button" aria-label="Next month" className={arrow} disabled={month >= monthStart(today)} onClick={() => setMonth(shiftMonth(month, 1))}><ChevronRight size={16} /></button>
            </div>

            <div className="mt-2 grid grid-cols-7 gap-y-1 text-center text-[12px]">
              {['Mo', 'Tu', 'We', 'Th', 'Fr', 'Sa', 'Su'].map((d) => <span key={d} className="py-1 text-[#8B8B94]">{d}</span>)}
              {Array.from({ length: blanks }, (_, i) => <span key={`b${i}`} />)}
              {days.map((day) => {
                const edge = day === from || day === to;
                const inside = to && day > from && day < to;
                return (
                  <button key={day} type="button" disabled={day > today} onClick={() => pickDay(day)}
                    aria-label={pretty(day)} aria-pressed={edge || !!inside}
                    className={`h-9 font-semibold disabled:text-white/20 ${edge ? 'rounded-[8px] bg-[#FF2B55] text-white' : inside ? 'bg-[#FF2B55]/20 text-white' : 'rounded-[8px] text-[#E4E4E7] enabled:hover:bg-white/10'} ${day === today && !edge ? 'ring-1 ring-inset ring-[#FF2B55]/60' : ''}`}>
                    {Number(day.slice(8))}
                  </button>
                );
              })}
            </div>

            <p className="mt-3 text-[12px] text-[#8B8B94]">
              From <b className="text-white">{pretty(from)}</b> to <b className="text-white">{to ? pretty(to) : 'pick a date'}</b>
            </p>
            <div className="mt-2 flex justify-end gap-2">
              <button type="button" onClick={() => setOpen(false)} className="rounded-[8px] px-3 py-2 text-[13px] font-bold text-[#A1A2A7] hover:bg-white/5">Cancel</button>
              <button type="button"
                onClick={() => { setChoice({ preset: 'custom', from, to: to || from }); setOpen(false); }}
                className="rounded-[8px] bg-[#FF2B55] px-4 py-2 text-[13px] font-bold text-white">Apply</button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
```

## Part 2: edit existing files (apply in order)

### `admin/src/components/ui.tsx`

**Find**
```tsx
import { ResponsiveContainer,
```
**Replace with**
```tsx
import { exact, short } from '../lib/format';
import { ResponsiveContainer,
```

**Find**
```tsx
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
```
**Delete it.**

**Find**
```tsx
const tip = { 
```
**Replace with**
```tsx
const tip = { formatter: (v: unknown) => short(Number(v)), 
```

**Find**
```tsx
<div className="text-white text-[28px] font-extrabold">{shown.toLocaleString()}</div>
```
**Replace with**
```tsx
<div className="text-white text-[28px] font-extrabold" title={exact(value)}>{short(shown)}</div>
```

**Find**
```tsx
margin={{ left: -20, right: 8, top: 8 }}
```
**Replace with**
```tsx
margin={{ left: 0, right: 8, top: 8 }}
```

**Find**
```tsx
<YAxis allowDecimals={false}
```
**Replace with**
```tsx
<YAxis allowDecimals={false} width={58} tickFormatter={short}
```

**Find**
```tsx
<span className="shrink-0">{r.n.toLocaleString()} · {share}%</span>
```
**Replace with**
```tsx
<span className="shrink-0" title={exact(r.n)}>{short(r.n)} · {share}%</span>
```

### `admin/src/pages/VisitorsPage.tsx`

**Find**
```tsx
AreaPanel, Range, Skeleton, StatCard, rangeName }
```
**Replace with**
```tsx
AreaPanel, Skeleton, StatCard }
```

**Find**
```tsx
const dayAgo = (n: number) => new Date(Date.now() - n * 864e5).toISOString().slice(0, 10);
```
**Replace with**
```tsx
import DateRangePicker from '../components/DateRangePicker';
import { addDays, iso, useRange } from '../lib/dateRange';
```

**Find**
```tsx
const [days, setDays] = useState(30);
  const { data, error } = useData<any>(`visitors?days=${days}&compare=1`);
```
**Replace with**
```tsx
const { from, to, label, query } = useRange();
  const { data, error } = useData<any>(`visitors?${query}&compare=1`);
  const oneDay = from === to;
  const length = (Date.parse(to) - Date.parse(from)) / 864e5 + 1;
```

**Find**
```tsx
Array.from({ length: days }, (_, i) => dayAgo(days - 1 - i))
```
**Replace with**
```tsx
Array.from({ length }, (_, i) => addDays(from, i))
```

**Find**
```tsx
// Today is drawn hour by hour (UTC).
```
**Replace with**
```tsx
// One day is drawn hour by hour (UTC).
```

**Find**
```tsx
Array.from({ length: new Date().getUTCHours() + 1 }
```
**Replace with**
```tsx
Array.from({ length: from === iso(new Date()) ? new Date().getUTCHours() + 1 : 24 }
```

**Find**
```tsx
const points = days === 1 ? hours : series;
```
**Replace with**
```tsx
const points = oneDay ? hours : series;
```

**Find**
```tsx
const sub = days === 1 ? 'Today by hour (UTC)' : rangeName(days);
```
**Replace with**
```tsx
const sub = oneDay ? `${label} by hour (UTC)` : label;
```

**Find**
```tsx
<Range days={days} set={setDays} />
```
**Replace with**
```tsx
<DateRangePicker />
```

**Find**
```tsx
import { useState } from 'react';
```
**Delete it.**

### `admin/src/components/ReportPage.tsx`

**Find**
```tsx
Panel, Range, RankTable, Skeleton, StatCard, rangeName, type Row
```
**Replace with**
```tsx
Panel, RankTable, Skeleton, StatCard, type Row
```

**Find**
```tsx
import { WorldMap } from './WorldMap';
```
**Replace with**
```tsx
import { WorldMap } from './WorldMap';
import DateRangePicker from './DateRangePicker';
import { useRange } from '../lib/dateRange';
import { exact, short } from '../lib/format';
```

**Find**
```tsx
const [days, setDays] = useState(30);
```
**Replace with**
```tsx
const { label: period, query } = useRange();
```

**Find**
```tsx
`visitors?days=${days}`
```
**Replace with**
```tsx
`visitors?${query}`
```

**Find**
```tsx
<Range days={days} set={setDays} />
```
**Replace with**
```tsx
<DateRangePicker />
```

**Find** (appears 4 times, replace all)
```tsx
sub={rangeName(days)}
```
**Replace with**
```tsx
sub={period}
```

**Find**
```tsx
{rows[i].n.toLocaleString()}
```
**Replace with**
```tsx
<span title={exact(rows[i].n)}>{short(rows[i].n)}</span>
```

**Find**
```tsx
{nice(k)} · {n.toLocaleString()}
```
**Replace with**
```tsx
{nice(k)} · {short(n)}
```

### `admin/src/pages/InstallsPage.tsx`

**Find**
```tsx
AreaPanel, Panel, Range, Skeleton, StatCard, rangeName }
```
**Replace with**
```tsx
AreaPanel, Panel, Skeleton, StatCard }
```

**Find**
```tsx
const dayAgo = (n: number) => new Date(Date.now() - n * 864e5).toISOString().slice(0, 10);
```
**Replace with**
```tsx
import DateRangePicker from '../components/DateRangePicker';
import { addDays, useRange } from '../lib/dateRange';
import { exact, short } from '../lib/format';
```

**Find**
```tsx
const [days, setDays] = useState(30);
  const { data, error } = useData<any>(`installs?days=${days}`);
```
**Replace with**
```tsx
const { from, to, label, query } = useRange();
  const { data, error } = useData<any>(`installs?${query}`);
  const length = (Date.parse(to) - Date.parse(from)) / 864e5 + 1;
```

**Find**
```tsx
Array.from({ length: days }, (_, i) => dayAgo(days - 1 - i))
```
**Replace with**
```tsx
Array.from({ length }, (_, i) => addDays(from, i))
```

**Find**
```tsx
<Range days={days} set={setDays} />
```
**Replace with**
```tsx
<DateRangePicker />
```

**Find**
```tsx
label={rangeName(days)}
```
**Replace with**
```tsx
label={label}
```

**Find** (appears 2 times, replace all)
```tsx
sub={rangeName(days)}
```
**Replace with**
```tsx
sub={label}
```

**Find**
```tsx
<span>{r.n} · {share}%</span>
```
**Replace with**
```tsx
<span title={exact(r.n)}>{short(r.n)} · {share}%</span>
```

**Find**
```tsx
import { useState } from 'react';
```
**Delete it.**

### `admin/src/components/WorldMap.tsx`

**Find**
```tsx
import { geoNaturalEarth1, geoPath } from 'd3-geo';
```
**Replace with**
```tsx
import { short } from '../lib/format';
import { geoNaturalEarth1, geoPath } from 'd3-geo';
```

**Find**
```tsx
{`${label(row.name)}: ${row.n.toLocaleString()}`}
```
**Replace with**
```tsx
{`${label(row.name)}: ${short(row.n)}`}
```

**Find**
```tsx
{`${r.name}: ${r.n.toLocaleString()}`}
```
**Replace with**
```tsx
{`${r.name}: ${short(r.n)}`}
```

### `worker/api.js`

**Find**
```js
// Everything the admin App Installs page shows
```
**Replace with**
```js
// ?from=YYYY-MM-DD&to=YYYY-MM-DD, both included. Anything invalid falls back to today.
function dates(url) {
  const today = new Date().toISOString().slice(0, 10);
  const read = (key) => {
    const v = url.searchParams.get(key) || "";
    return /^\d{4}-\d{2}-\d{2}$/.test(v) && !Number.isNaN(Date.parse(v)) ? v : today;
  };
  const [since, until] = [read("from"), read("to")].sort();
  const length = (Date.parse(until) - Date.parse(since)) / 864e5 + 1;
  return { since, until, today, length };
}

// Everything the admin App Installs page shows
```

**Find**
```js
  const days = Math.min(Math.max(Number(url.searchParams.get("days")) || 30, 1), 365);
  const today = new Date().toISOString().slice(0, 10);
  const since = new Date(Date.now() - (days - 1) * 864e5).toISOString().slice(0, 10);
```
**Replace with**
```js
  const { since, until, today } = dates(url);
```

**Find**
```js
FROM installs WHERE day >= ? GROUP BY ${col} ORDER BY n DESC LIMIT 10`,
    args: [since],
```
**Replace with**
```js
FROM installs WHERE day >= ? AND day <= ? GROUP BY ${col} ORDER BY n DESC LIMIT 10`,
    args: [since, until],
```

**Find**
```js
COALESCE(SUM(day >= ?), 0) AS range, COALESCE(SUM(day = ?), 0) AS today FROM installs`, args: [since, today]
```
**Replace with**
```js
COALESCE(SUM(day >= ? AND day <= ?), 0) AS range, COALESCE(SUM(day = ?), 0) AS today FROM installs`, args: [since, until, today]
```

**Find**
```js
"SELECT day, COUNT(*) AS n FROM installs WHERE day >= ? GROUP BY day", args: [since]
```
**Replace with**
```js
"SELECT day, COUNT(*) AS n FROM installs WHERE day >= ? AND day <= ? GROUP BY day", args: [since, until]
```

**Find**
```js
"SELECT COUNT(*) AS n FROM visits WHERE day >= ?", args: [since]
```
**Replace with**
```js
"SELECT COUNT(*) AS n FROM visits WHERE day >= ? AND day <= ?", args: [since, until]
```

**Find**
```js
  const days = Math.max(1, Math.min(Number(url.searchParams.get("days")) || 30, 365));
  const since = new Date(Date.now() - (days - 1) * 864e5).toISOString().slice(0, 10);
```
**Replace with**
```js
  const { since, until, length } = dates(url);
```

**Find**
```js
FROM visits WHERE day >= ? GROUP BY ${colName} ORDER BY n DESC LIMIT ${limit}`,
      args: [since],
```
**Replace with**
```js
FROM visits WHERE day >= ? AND day <= ? GROUP BY ${colName} ORDER BY n DESC LIMIT ${limit}`,
      args: [since, until],
```

**Find**
```js
WHERE day >= ? GROUP BY day ORDER BY day DESC`, args: [since] }
```
**Replace with**
```js
WHERE day >= ? AND day <= ? GROUP BY day ORDER BY day DESC`, args: [since, until] }
```

**Find**
```js
new Date(Date.now() - (days * 2 - 1) * 864e5).toISOString()
```
**Replace with**
```js
new Date(Date.parse(since) - length * 864e5).toISOString()
```

**Find**
```js
args: [new Date().toISOString().slice(0, 10)] },
```
**Replace with**
```js
args: [since] },
```

**Find**
```js
body.hourly = hourly.rows;
```
**Replace with**
```js
body.hourly = since === until ? hourly.rows : [];
```

Then delete `admin/src/components/DateRangeFilter.tsx` (the old filter; nothing imports it).

## Part 3: verify and deploy
```bash
npm --prefix admin run build   # must succeed
node --check worker/api.js
npx wrangler deploy
```
`tsc --noEmit` already reports some errors before this update. Do not fix them here.

Check on the live Admin:
1. It opens on Today, with an hourly chart.
2. Pick a From and To date, press Apply: the URL in DevTools > Network has `from=` and `to=`.
3. Go to Countries: the same dates are still selected.
4. Reload: back to Today.
