import { useState } from 'react';
import { Page, Card, Stat, Bars, useData, type Report } from '../../components/report';

export default function DevicesPage() {
  const [days, setDays] = useState(30);
  const { data, error } = useData<Report>(`report?days=${days}`);
  return (
    <Page title="Devices" about="What people use to watch." days={days} setDays={setDays} error={error}>
      <Stat label="Installed app visitors" value={data?.daily.reduce((s, d) => s + (d.pwaVisitors || 0), 0) || 0} />
      <div className="grid gap-4 md:grid-cols-3">
        <Card title="Device type"><Bars data={data?.totals.devices} /></Card>
        <Card title="Browser"><Bars data={data?.totals.browsers} /></Card>
        <Card title="Operating system"><Bars data={data?.totals.os} /></Card>
      </div>
    </Page>
  );
}
