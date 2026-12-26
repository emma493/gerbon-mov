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
