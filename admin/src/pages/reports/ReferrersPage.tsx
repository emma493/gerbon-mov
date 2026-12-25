import { useState } from 'react';
import { Page, Card, Stat, Bars, useData } from '../../components/report';

type Row = { name: string; n: number };

export default function ReferrersPage() {
  const [days, setDays] = useState(30);
  const { data, error } = useData<any>(`visitors?days=${days}`);

  const total = data?.daily.reduce((s, d: any) => s + d.visitors, 0) ?? 0;
  const referrers = (data?.referrers || []).map((r: Row) => ({ ...r, name: r.name || 'direct' }));
  const referrersSorted = [...referrers].sort((a: Row, b: Row) => b.n - a.n);

  return (
    <Page title="Traffic Sources" about="Where your visitors come from." days={days} setDays={setDays} error={error}>
      <div className="grid gap-4 md:grid-cols-4">
        <Stat label="Total referrers" value={referrersSorted.length} />
        <Stat label="Top referrer" value={referrersSorted[0]?.name || '—'} />
        <Stat label="Top referrer visitors" value={referrersSorted[0]?.n?.toLocaleString() || '0'} />
        <Stat label="Total visitors" value={total.toLocaleString()} />
      </div>

      <Card title="Visitors by referrer">
        <Bars
          data={Object.fromEntries(referrersSorted.map((r) => [r.name, r.n]))}
          limit={25}
        />
      </Card>

      <Card title="Referrer table">
        <table className="w-full text-[13px] text-[#E1E2E6] border-collapse">
          <thead>
            <tr className="text-[#8A8B91]">
              <th className="text-left py-2">Referrer</th>
              <th className="text-right py-2">Visitors</th>
              <th className="text-right py-2">Share</th>
            </tr>
          </thead>
          <tbody>
            {referrersSorted.map((r) => {
              const share = total ? Math.round((r.n / total) * 100) : 0;
              return (
                <tr key={r.name} className="border-t border-white/10">
                  <td className="py-2 truncate max-w-[240px]">{r.name}</td>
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
