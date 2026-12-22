import { useState } from 'react';
import { Page, Card, useData } from '../../components/report';

type Row = { day: string; users: number; back1: number; back7: number };

export default function RetentionPage() {
  const [days, setDays] = useState(30);
  const { data = [], error } = useData<Row[]>(`retention?days=${days}`);
  // A day is only judged once enough time has passed
  const pct = (r: Row, n: number, after: number) =>
    Date.now() - Date.parse(r.day) < (after + 1) * 864e5 ? 'too soon' : `${Math.round((n / r.users) * 100)}%`;
  return (
    <Page title="Retention" about="Of the people first seen on a day, how many came back later." days={days} setDays={setDays} error={error}>
      <Card title="By first visit day">
        <table className="w-full text-[13px] text-[#E1E2E6]">
          <thead><tr className="text-left text-[#8A8B91]"><th>First seen</th><th>People</th><th>Back after 1+ days</th><th>Back after 7+ days</th></tr></thead>
          <tbody>
            {data.map((r) => (
              <tr key={r.day} className="border-t border-white/10">
                <td className="py-2">{r.day}</td><td>{r.users}</td><td>{pct(r, r.back1, 1)}</td><td>{pct(r, r.back7, 7)}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </Card>
    </Page>
  );
}
