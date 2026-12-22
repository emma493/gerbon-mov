import { useState } from 'react';
import { Page, Card, Bars, toMap, useData, type Report } from '../../components/report';
import { Country } from '../../components/Flag';

type Named = { name: string; n: number }[];

function Detail({ code, days }: { code: string; days: number }) {
  const { data, error } = useData<{ videos: Named; referrers: Named; cities: Named }>(`country/${code}?days=${days}`);
  if (error) return <p className="text-[#FF2B55] text-[13px]">Could not load: {error}</p>;
  return (
    <div className="grid gap-4 md:grid-cols-3">
      <Card title="Cities"><Bars data={toMap(data?.cities)} /></Card>
      <Card title="Top videos (ID)"><Bars data={toMap(data?.videos)} /></Card>
      <Card title="Referrers"><Bars data={toMap(data?.referrers)} /></Card>
    </div>
  );
}

export default function CountriesPage() {
  const [days, setDays] = useState(30);
  const [code, setCode] = useState('');
  const { data, error } = useData<Report>(`report?days=${days}`);
  return (
    <Page title="Countries" about="Where your visitors are. Tap a country to see more." days={days} setDays={setDays} error={error}>
      {code && (
        <>
          <h2 className="text-white text-[18px] font-bold"><Country code={code} /></h2>
          <Detail code={code} days={days} />
          <Card title="Visitors by day">
            <Bars sort={false} limit={90} data={Object.fromEntries((data?.daily || []).map((d) => [d.day, d.countries?.[code] || 0]))} />
          </Card>
        </>
      )}
      <Card title="All countries">
        <Bars limit={250} data={data?.totals.countries} label={(c) => (
          <button onClick={() => setCode(c)} className="hover:underline"><Country code={c} /></button>
        )} />
      </Card>
    </Page>
  );
}
