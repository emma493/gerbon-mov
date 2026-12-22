import { useEffect, useState, type ReactNode } from 'react';
import { poll } from '../lib/api';

export type Report = {
  daily: ({ day: string; countries?: Record<string, number> } & Record<string, any>)[];
  totals: Record<string, Record<string, number>>;
};

export function useData<T>(path: string, ms = 300_000) {
  const [state, set] = useState<{ path: string; data?: T; error?: string }>({ path });
  useEffect(() => poll<T>(path, ms, (data) => set({ path, data }), (e) => set({ path, error: e.message })), [path, ms]);
  return state.path === path ? state : { path };
}

export function Page({ title, about, days, setDays, error, children }: {
  title: string; about: string; days?: number; setDays?: (d: number) => void; error?: string; children: ReactNode;
}) {
  return (
    <div className="grid gap-4">
      <div className="flex items-center justify-between gap-3 flex-wrap">
        <div>
          <h1 className="text-white text-[22px] font-extrabold">{title}</h1>
          <p className="text-[#8A8B91] text-[13px] mt-1">{about}</p>
        </div>
        {setDays && (
          <div className="flex gap-2">
            {[1, 7, 30, 90].map((d) => (
              <button key={d} onClick={() => setDays(d)}
                className={`px-3 py-2 rounded-[8px] text-[13px] font-bold ${d === days ? 'bg-[#FF2B55] text-white' : 'bg-[#1E1F27] text-[#A1A2A7]'}`}>
                {d === 1 ? 'Today' : `${d} days`}
              </button>
            ))}
          </div>
        )}
      </div>
      {error && <p className="text-[#FF2B55] text-[13px]">Could not load: {error}</p>}
      {children}
    </div>
  );
}

export function Card({ title, children }: { title: string; children: ReactNode }) {
  return (
    <section className="rounded-[14px] p-4 overflow-x-auto bg-[#1E1F27]">
      <h2 className="text-white text-[14px] font-bold mb-3">{title}</h2>
      {children}
    </section>
  );
}

export const Stat = ({ label, value }: { label: string; value: ReactNode }) => (
  <Card title={label}><div className="text-white text-[28px] font-extrabold">{value}</div></Card>
);
const Empty = () => <p className="text-[#8A8B91] text-[13px]">No data yet.</p>;

export function Bars({ data = {}, label = (k: string) => k as ReactNode, limit = 10, sort = true }: {
  data?: Record<string, number>; label?: (k: string) => ReactNode; limit?: number; sort?: boolean;
}) {
  const all = Object.entries(data).sort(sort ? (a, b) => b[1] - a[1] : (a, b) => a[0].localeCompare(b[0]));
  const total = all.reduce((s, [, n]) => s + n, 0);
  if (!total) return <Empty />;
  return (
    <ul className="grid gap-2">
      {all.slice(0, limit).map(([k, n]) => (
        <li key={k} className="text-[13px] text-[#E1E2E6]">
          <div className="flex justify-between gap-3">
            <span className="truncate">{label(k)}</span>
            <span className="shrink-0">{n.toLocaleString()} · {Math.round((n / total) * 100)}%</span>
          </div>
          <div className="h-[4px] mt-1 rounded bg-white/10">
            <div className="h-full rounded bg-[#FF2B55]" style={{ width: `${(n / total) * 100}%` }} />
          </div>
        </li>
      ))}
    </ul>
  );
}

export const toMap = (rows: { name: string; n: number }[] = []) =>
  Object.fromEntries(rows.map((r) => [r.name || 'direct', r.n]));
