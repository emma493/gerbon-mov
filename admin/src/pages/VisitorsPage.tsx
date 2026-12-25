import { useState } from 'react';
import { Page, Card, Stat, Bars, useData } from '../../components/report';

export default function VisitorsPage() {
  const [days, setDays] = useState(30);
  const { data, error } = useData<any>(`visitors?days=${days}`);

  const total = data?.daily.reduce((s, d: any) => s + d.visitors, 0) ?? 0;
  const returning = data?.daily.reduce((s, d: any) => s + d.back, 0) ?? 0;

  return (
    <Page title="Visitors" about="Every visit to the site. Visitors are counted once per day." days={days} setDays={setDays} error={error}>
      <div className="grid gap-4 md:grid-cols-4">
        <Stat label="Total visitors" value={total.toLocaleString()} />
        <Stat label="New" value={total === 0 ? '0' : Math.round(((total - returning) / total) * 100)} + '%'} />
        <Stat label="Returning" value={total === 0 ? '0' : Math.round((returning / total) * 100)} + '%'} />
        <Stat label="Page views" value={data?.daily.reduce((s: any, d: any) => s + d.visitors, 0)?.toLocaleString() || '0'} />
      </div>

      <Card title="Visitors per day">
        <Bars
          sort={false}
          limit={90}
          data={Object.fromEntries((data?.daily || []).map((d: any) => [d.day, d.visitors]))}
        />
      </Card>
    </Page>
  );
}
