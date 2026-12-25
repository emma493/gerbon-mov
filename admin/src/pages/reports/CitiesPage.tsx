import { useState } from 'react';
import { Page, Card, Stat, Bars, useData } from '../../components/report';

type Row = { name: string; n: number };

export default function CitiesPage() {
  const [days, setDays] = useState(30);
  const { data, error } = useData<any>(`/api/admin/visitors?days=${days}`);

  const total = data?.daily.reduce((s, d: any) => s + d.visitors, 0) ?? 0;
  const cities = data?.cities || [];
  const citiesSorted = [...cities].sort((a: Row, b: Row) => b.n - a.n);

  return (
    <Page title="Cities" about="Visitor cities ranked by visit count." days={days} setDays={setDays} error={error}>
      <div className="grid gap-4 md:grid-cols-4">
        <Stat label="Total cities" value={citiesSorted.length} />
        <Stat label="Top city" value={citiesSorted[0]?.name || '—'} />
        <Stat label="Top city visitors" value={citiesSorted[0]?.n?.toLocaleString() || '0'} />
        <Stat label="Total visitors" value={total.toLocaleString()} />
      </div>

      <Card title="Visitors by city">
        <Bars
          data={Object.fromEntries(citiesSorted.map((r) => [r.name, r.n]))}
          limit={25}
        />
      </Card>

      <Card title="City table">
        <table className="w-full text-[13px] text-[#E1E2E6] border-collapse">
          <thead>
            <tr className="text-[#8A8B91]">
              <th className="text-left py-2">City</th>
              <th className="text-right py-2">Visitors</th>
              <th className="text-right py-2">Share</th>
            </tr>
          </thead>
          <tbody>
            {citiesSorted.map((r) => {
              const share = total ? Math.round((r.n / total) * 100) : 0;
              return (
                <tr key={r.name} className="border-t border-white/10">
                  <td className="py-2 truncate max-w-[200px]">{r.name}</td>
                  <td className="text-right py-2">{r.n.toLocaleString()}</td>
                  <td className="text-right py-2">{share}%</td>
                </tr>
              );
            })}
          </tbody>
        </table>
      </Card>
    </Page>
  );
}
