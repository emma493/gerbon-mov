import { useData } from '../components/report';
import { Country } from '../components/Flag';
import { AreaPanel, Panel, Skeleton, StatCard } from '../components/ui';

import DateRangePicker from '../components/DateRangePicker';
import { addDays, useRange } from '../lib/dateRange';
import { exact, short } from '../lib/format';

const nice = (s: string) => (s || 'unknown').replace(/_/g, ' ').replace(/^./, (c) => c.toUpperCase());
const GROUPS = [['os', 'Operating system'], ['device', 'Device'], ['browser', 'Browser'], ['country', 'Country'], ['source', 'Installed from']];

export default function InstallsPage() {
  const { from, to, label, query } = useRange();
  const { data, error } = useData<any>(`installs?${query}`);
  const length = (Date.parse(to) - Date.parse(from)) / 864e5 + 1;
  const series = Array.from({ length }, (_, i) => addDays(from, i))
    .map((day) => ({ day, n: data?.daily.find((d: any) => d.day === day)?.n || 0 }));
  // One day is drawn hour by hour (UTC)
  const last = to === new Date().toISOString().slice(0, 10) ? new Date().getUTCHours() + 1 : 24;
  const hours = Array.from({ length: last }, (_, h) => ({
    day: `${String(h).padStart(2, '0')}:00`, n: data?.hourly?.find((x: any) => x.hour === h)?.n || 0,
  }));

  return (
    <div className="grid gap-4">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <h1 className="text-white text-[22px] font-extrabold">App Installs</h1>
        <DateRangePicker />
      </div>
      {error && <p className="text-[#FF2B55] text-[13px]">Could not load: {error}</p>}
      {!data ? (!error && <Skeleton />) : (
        <>
          <div className="grid gap-4 md:grid-cols-3">
            <StatCard label="All time" value={data.total} />
            <StatCard label={label} value={data.range} />
            <Panel title="Per 100 daily visitors">
              <div className="text-white text-[28px] font-extrabold">{data.visits ? ((data.range / data.visits) * 100).toFixed(1) : '0'}</div>
            </Panel>
          </div>
          <AreaPanel title="Installs over time" sub={label} data={from === to ? hours : series} field="n" color="#FF2B55" />
          <div className="grid gap-4 md:grid-cols-2 lg:grid-cols-3">
            {GROUPS.map(([field, title]) => (
              <Panel key={field} title={title} sub={label}>
                {!data[field].length && <p className="text-[#8B8B94] text-[13px]">No installs yet.</p>}
                {data[field].map((r: { name: string; n: number }) => {
                  const share = data.range ? Math.round((r.n / data.range) * 100) : 0;
                  return (
                    <div key={r.name} className="py-1.5 text-[13px] text-[#E4E4E7]">
                      <div className="flex justify-between gap-2">
                        {field === 'country' ? <Country code={r.name} /> : <span>{nice(r.name)}</span>}
                        <span title={exact(r.n)}>{short(r.n)} · {share}%</span>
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
