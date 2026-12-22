import { useState } from 'react';
import { Page, Card, Stat, Bars, useData, type Report } from '../../components/report';

export default function AudiencePage() {
  const [days, setDays] = useState(30);
  const { data, error } = useData<Report>(`report?days=${days}`);
  const sum = (k: string) => (data?.daily.reduce((s, d) => s + (d[k] || 0), 0) || 0).toLocaleString();
  return (
    <Page title="Audience" about="How many people visit and when. Visitors are counted once per day." days={days} setDays={setDays} error={error}>
      <div className="grid gap-3 grid-cols-2 lg:grid-cols-4">
        <Stat label="Visitors" value={sum('visitors')} />
        <Stat label="New" value={sum('newVisitors')} />
        <Stat label="Returning" value={sum('returningVisitors')} />
        <Stat label="Page views" value={sum('pageviews')} />
      </div>
      <div className="grid gap-4 md:grid-cols-2">
        <Card title="Visitors by day">
          <Bars sort={false} limit={90} data={Object.fromEntries((data?.daily || []).map((d) => [d.day, d.visitors || 0]))} />
        </Card>
        <Card title="Page views by hour (UTC)">
          <Bars sort={false} limit={24} data={data?.totals.hours} label={(h) => `${h}:00`} />
        </Card>
      </div>
    </Page>
  );
}
