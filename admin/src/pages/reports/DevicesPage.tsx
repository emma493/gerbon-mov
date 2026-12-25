import { useState } from 'react';
import { Page, Card, Stat, Bars, useData } from '../../components/report';

type Row = { name: string; n: number };

export default function DevicesPage() {
  const [days, setDays] = useState(30);
  const { data, error } = useData<any>(`/api/admin/visitors?days=${days}`);

  const total = data?.daily.reduce((s, d: any) => s + d.visitors, 0) ?? 0;
  const devices = data?.devices || [];
  const devicesSorted = [...devices].sort((a: Row, b: Row) => b.n - a.n);

  const deviceLabels: Record<string, string> = {
    mobile: 'Mobile',
    desktop: 'Desktop',
    tablet: 'Tablet',
    other: 'Other',
  };

  return (
    <Page title="Devices" about="Visitor devices ranked by visit count." days={days} setDays={setDays} error={error}>
      <div className="grid gap-4 md:grid-cols-4">
        <Stat label="Total device types" value={devicesSorted.length} />
        <Stat label="Top device" value={devicesSorted[0]?.name || '—'} />
        <Stat label="Top device visitors" value={devicesSorted[0]?.n?.toLocaleString() || '0'} />
        <Stat label="Total visitors" value={total.toLocaleString()} />
      </div>

      <Card title="Visitors by device">
        <Bars
          data={Object.fromEntries(devicesSorted.map((r) => [deviceLabels[r.name] || r.name, r.n]))}
          limit={25}
        />
      </Card>

      <Card title="Device table">
        <table className="w-full text-[13px] text-[#E1E2E6] border-collapse">
          <thead>
            <tr className="text-[#8A8B91]">
              <th className="text-left py-2">Device</th>
              <th className="text-right py-2">Visitors</th>
              <th className="text-right py-2">Share</th>
            </tr>
          </thead>
          <tbody>
            {devicesSorted.map((r) => {
              const share = total ? Math.round((r.n / total) * 100) : 0;
              return (
                <tr key={r.name} className="border-t border-white/10">
                  <td className="py-2 truncate max-w-[200px]">{deviceLabels[r.name] || r.name}</td>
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
