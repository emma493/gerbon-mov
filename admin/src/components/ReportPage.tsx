import { type ReactNode, useState } from 'react';
import DateRangePicker from './DateRangePicker';
import { useRange } from '../lib/dateRange';
import { exact, short } from '../lib/format';
import { Monitor, Smartphone, Tablet } from 'lucide-react';
import { useData } from './report';
import { WorldMap } from './WorldMap';
import { Donut, Tree, Panel, RankTable, Skeleton, StatCard, type Row } from './ui';

type Kind = 'donut' | 'half' | 'tree' | 'podium' | 'tiles';
type Props = { title: string; field: string; kind: Kind; label?: (n: string) => string; cell?: (n: string, host?: string) => ReactNode; group?: (n: string) => string };

const NAMES: Record<string, string> = { ios: 'iOS', macos: 'macOS', chromeos: 'ChromeOS' };
const nice = (n: string) => NAMES[n] || (n || 'unknown').replace(/_/g, ' ').replace(/^./, (c) => c.toUpperCase());
const ICONS: Record<string, typeof Monitor> = { mobile: Smartphone, tablet: Tablet, desktop: Monitor };

export default function ReportPage({ title, field, kind, label = nice, cell, group }: Props) {
  const { label: period, query } = useRange();
  const [active, setActive] = useState('');
  const { data, error } = useData<any>(`visitors?${query}&field=${field}`);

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
        <DateRangePicker />
      </div>
      {error && <p className="text-[#FF2B55] text-[13px]">Could not load: {error}</p>}
      {!data ? (!error && <Skeleton />) : !rows.length ? (
        <Panel title="No visitors yet" sub={period}><p className="text-[#8B8B94] text-[13px]">Try a longer time range.</p></Panel>
      ) : (
        <>
          <p className="rounded-[10px] bg-[#FF2B55]/10 p-3 text-[13px] text-white">{label(rows[0].name)} leads with {pct(rows[0].n)}% of your visitors.</p>
          <div className="grid gap-4 md:grid-cols-3">
            <StatCard label={`Visitors · ${period}`} value={total} />
            <StatCard label={rows.length === 20 ? 'Listed (top 20)' : 'Listed'} value={rows.length} />
            <StatCard label="Leader's visitors" value={rows[0].n} />
          </div>
          {(field === 'countries' || field === 'cities') && (
            <Panel title="Map" sub={period}>
              <WorldMap rows={raw} cities={field === 'cities'} label={label} />
            </Panel>
          )}
          <div className="grid gap-4 lg:grid-cols-2">
            <Panel title="Breakdown" sub={period}>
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
                      <p className="mt-1"><span title={exact(rows[i].n)}>{short(rows[i].n)}</span></p>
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
                        <p className="text-[12px] text-[#8B8B94]">{nice(k)} · {short(n)}</p>
                      </div>
                    );
                  })}
                </div>
              )}
            </Panel>
            <Panel title="Ranking" sub={period}>
              <RankTable rows={group ? raw : rows} total={total} label={label} cell={cell ? (n) => cell(n, (raw as (Row & { host?: string })[]).find((r) => r.name === n)?.host) : label} active={active} setActive={setActive} file={title} />
            </Panel>
          </div>
        </>
      )}
    </div>
  );
}
