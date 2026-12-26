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
          innerRadius={half ? 85 : 130} outerRadius={half ? 130 : 100} stroke="none"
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
