import { useState } from 'react';
import { Page, Card, Stat, Bars, useData } from '../../components/report';
import { Country } from '../../components/Flag';

type Row = { name: string; n: number };

export default function CountriesPage() {
  const [days, setDays] = useState(30);
  const { data, error } = useData<any>(`/api/admin/visitors?days=${days}`);

  const total = data?.daily.reduce((s, d: any) => s + d.visitors, 0) ?? 0;
  const countries = data?.countries || [];
  const countriesSorted = [...countries].sort((a: Row, b: Row) => b.n - a.n);

  return (
    <Page title="Countries" about="Visitor countries ranked by visit count." days={days} setDays={setDays} error={error}>
      <div className="grid gap-4 md:grid-cols-2 lg:grid-cols-4">
        <Stat label="Total countries" value={countriesSorted.length} />
        <Stat label="Top country" value={countriesSorted[0]?.name || '—'} />
        <Stat label="Top country visitors" value={countriesSorted[0]?.n?.toLocaleString() || '0'} />
        <Stat label="Total visitors" value={total.toLocaleString()} />
      </div>

      <Card title="Visitors by country">
        <Bars
          data={Object.fromEntries(countriesSorted.map((r) => [r.name, r.n]))}
          label={(c: string) => (
            <span className="flex items-center gap-2">
              <Country code={c} />
              {countryName(c)}
            </span>
          )}
          limit={25}
        />
      </Card>

      <Card title="Country table">
        <table className="w-full text-[13px] text-[#E1E2E6] border-collapse">
          <thead>
            <tr className="text-[#8A8B91]">
              <th className="text-left py-2">Country</th>
              <th className="text-right py-2">Visitors</th>
              <th className="text-right py-2">Share</th>
            </tr>
          </thead>
          <tbody>
            {countriesSorted.map((r) => {
              const share = total ? Math.round((r.n / total) * 100) : 0;
              return (
                <tr key={r.name} className="border-t border-white/10">
                  <td className="py-2 flex items-center gap-2">
                    <Country code={r.name} />
                    <span className="truncate">{countryName(r.name)}</span>
                  </td>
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
