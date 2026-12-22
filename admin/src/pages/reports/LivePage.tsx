import { Page, Card, Stat, Bars, useData } from '../../components/report';
import { Country } from '../../components/Flag';

type Row = { country: string; page: string; device: string; n: number };
const group = (rows: Row[], key: 'country' | 'page' | 'device') =>
  rows.reduce<Record<string, number>>((m, r) => ({ ...m, [r[key]]: (m[r[key]] || 0) + r.n }), {});

export default function LivePage() {
  const { data = [], error } = useData<Row[]>('live', 20_000);
  return (
    <Page title="Live" about="Who is on the site in the last 3 minutes. Refreshes every 20 seconds." error={error}>
      <Stat label="Online now" value={data.reduce((s, r) => s + r.n, 0)} />
      <div className="grid gap-4 md:grid-cols-3">
        <Card title="Countries"><Bars data={group(data, 'country')} label={(c) => <Country code={c} />} /></Card>
        <Card title="Pages"><Bars data={group(data, 'page')} /></Card>
        <Card title="Devices"><Bars data={group(data, 'device')} /></Card>
      </div>
    </Page>
  );
}
