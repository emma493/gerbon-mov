import { useState } from 'react';
import { Page, Card, Bars, useData, type Report } from '../../components/report';

export default function SourcesPage() {
  const [days, setDays] = useState(30);
  const { data, error } = useData<Report>(`report?days=${days}`);
  return (
    <Page title="Traffic Sources" about="How people find you, including your tracked links." days={days} setDays={setDays} error={error}>
      <Card title="Sources"><Bars limit={50} data={data?.totals.sources} /></Card>
    </Page>
  );
}
