import { useData } from '../components/report';
import { AreaPanel, Skeleton, StatCard } from '../components/ui';

import DateRangePicker from '../components/DateRangePicker';
import { addDays, iso, useRange } from '../lib/dateRange';

export default function VisitorsPage() {
  const { from, to, label, query } = useRange();
  const { data, error } = useData<any>(`visitors?${query}&compare=1`);
  const oneDay = from === to;
  const length = (Date.parse(to) - Date.parse(from)) / 864e5 + 1;

  const now: { day: string; visitors: number; back: number }[] = data?.daily || [];
  const sum = (k: 'visitors' | 'back') => now.reduce((s, d) => s + d[k], 0);

  // Fill quiet days with zero, starting from the first day that has data
  const first = now.map((d) => d.day).sort()[0];
  const series = Array.from({ length }, (_, i) => addDays(from, i))
    .filter((day) => first && day >= first)
    .map((day) => {
      const d = now.find((x) => x.day === day);
      const visitors = d?.visitors || 0;
      const returning = d?.back || 0;
      return { day, visitors, returning, fresh: visitors - returning };
    });

  // One day is drawn hour by hour (UTC).
  const hours = Array.from({ length: from === iso(new Date()) ? new Date().getUTCHours() + 1 : 24 }, (_, h) => {
    const d = data?.hourly?.find((x: any) => x.hour === h);
    const visitors = d?.visitors || 0;
    const returning = d?.back || 0;
    return { day: `${String(h).padStart(2, '0')}:00`, visitors, returning, fresh: visitors - returning };
  });
  const points = oneDay ? hours : series;

  const sub = oneDay ? `${label} by hour (UTC)` : label;
  const total = sum('visitors');
  const back = sum('back');
  const prev = data?.prev;

  return (
    <div className="grid gap-4">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <h1 className="text-white text-[22px] font-extrabold">Dashboard</h1>
        <DateRangePicker />
      </div>
      {error && <p className="text-[#FF2B55] text-[13px]">Could not load: {error}</p>}
      {!data ? (!error && <Skeleton />) : (
        <>
          <div className="grid gap-4 md:grid-cols-4">
            <StatCard label="All time" value={data.allTime} />
            <StatCard label={label} value={total} prev={prev?.visitors ?? 0} />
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
