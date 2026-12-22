import { useState } from 'react';
import { Page, Card, Bars, useData } from '../../components/report';

type Row = { id: string; caption?: string; creator?: string; views: number; likes?: number };

export default function ContentPage() {
  const [days, setDays] = useState(30);
  const { data = [], error } = useData<Row[]>(`report-content?days=${days}`);
  const creators = data.reduce<Record<string, number>>(
    (m, r) => ({ ...m, [r.creator || 'No creator']: (m[r.creator || 'No creator'] || 0) + r.views }), {});
  return (
    <Page title="Content" about="Your 100 most viewed videos in this period. Likes are all-time." days={days} setDays={setDays} error={error}>
      <Card title="Creators (from these videos)"><Bars data={creators} /></Card>
      <Card title="Top videos">
        <table className="w-full text-[13px] text-[#E1E2E6]">
          <thead><tr className="text-left text-[#8A8B91]"><th>Video</th><th>Creator</th><th>Views</th><th>Likes</th></tr></thead>
          <tbody>
            {data.map((r) => (
              <tr key={r.id} className="border-t border-white/10">
                <td className="py-2 pr-3 max-w-[240px] truncate">{r.caption || r.id}</td>
                <td className="pr-3">{r.creator || '—'}</td><td>{r.views}</td><td>{r.likes ?? 0}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </Card>
    </Page>
  );
}
