import { useEffect, useState } from 'react';
import { api } from '../lib/api';
import { Flag, countryName } from '../components/Flag';

type Row = { name: string; n: number };
type Report = {
  daily: { day: string; visitors: number; back: number }[];
  countries: Row[]; cities: Row[]; referrers: Row[]; sources: Row[];
  devices: Row[]; browsers: Row[]; os: Row[];
};

const card = 'rounded-[14px] bg-[#1E1F27] p-4';

function List({ title, rows, country }: { title: string; rows: Row[]; country?: boolean }) {
  return (
    <div className={card}>
      <h2 className="text-white font-bold mb-2">{title}</h2>
      {rows.map((r) => (
        <div key={r.name} className="flex justify-between gap-3 py-1 text-[13px] text-[#C9CACF]">
          <span className="truncate inline-flex items-center gap-2">
            {country && <Flag code={r.name} />}
            {country ? countryName(r.name) : r.name || 'None'}
          </span>
          <span className="tabular-nums">{r.n.toLocaleString()}</span>
        </div>
      ))}
    </div>
  );
}

export default function VisitorsPage() {
  const [days, setDays] = useState(30);
  const [data, setData] = useState<Report | null>(null);
  const [error, setError] = useState('');

  useEffect(() => {
    let alive = true;
    setData(null);
    setError('');
    api<Report>(`visitors?days=${days}`)
      .then((d) => alive && setData(d))
      .catch((e) => alive && setError(e.message));
    return () => { alive = false; };
  }, [days]);

  const total = data?.daily.reduce((s, d) => s + d.visitors, 0) ?? 0;
  const returning = data?.daily.reduce((s, d) => s + d.back, 0) ?? 0;

  return (
    <div className="space-y-4">
      <div className="flex justify-between items-center">
        <h1 className="text-white text-[22px] font-extrabold">Visitors</h1>
        <select value={days} onChange={(e) => setDays(Number(e.target.value))}
          className="bg-[#1E1F27] text-white rounded-lg px-3 py-2 text-[13px]">
          <option value={1}>Today</option>
          <option value={7}>Last 7 days</option>
          <option value={30}>Last 30 days</option>
          <option value={90}>Last 90 days</option>
        </select>
      </div>
      {error && <p className="text-[#FF2B55]">Could not load: {error}</p>}
      {!data && !error && <p className="text-[#8A8B91]">Loading…</p>}
      {data && (
        <>
          <div className="grid grid-cols-3 gap-3">
            {[['Total', total], ['New', total - returning], ['Returning', returning]].map(([label, n]) => (
              <div key={label} className={card}>
                <div className="text-[#8A8B91] text-[12px]">{label}</div>
                <div className="text-white text-[26px] font-black">{n.toLocaleString()}</div>
              </div>
            ))}
          </div>
          <div className="grid gap-3 md:grid-cols-2">
            <List title="Per day" rows={data.daily.map((d) => ({ name: d.day, n: d.visitors }))} />
            <List title="Countries" rows={data.countries} country />
            <List title="Cities" rows={data.cities} />
            <List title="Referrers" rows={data.referrers} />
            <List title="Sources" rows={data.sources} />
            <List title="Devices" rows={data.devices} />
            <List title="Browsers" rows={data.browsers} />
            <List title="Operating systems" rows={data.os} />
          </div>
        </>
      )}
    </div>
  );
}
