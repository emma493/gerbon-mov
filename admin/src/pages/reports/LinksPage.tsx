import { useEffect, useState } from 'react';
import { Page, Card, Bars } from '../../components/report';
import { Country } from '../../components/Flag';
import { api } from '../../lib/api';

type Link = { slug: string; path: string; countries: Record<string, number> };
const input = 'bg-[#0F1014] text-white text-[13px] rounded-[8px] px-3 py-2';

export default function LinksPage() {
  const [days, setDays] = useState(30);
  const [links, setLinks] = useState<Link[]>([]);
  const [slug, setSlug] = useState('');
  const [path, setPath] = useState('/');
  const [error, setError] = useState('');

  const load = () => api<Link[]>(`links?days=${days}`).then(setLinks).catch((e) => setError(e.message));
  useEffect(() => { load(); }, [days]);
  const run = (p: Promise<unknown>) => p.then(() => { setError(''); load(); }).catch((e) => setError(e.message));

  return (
    <Page title="Tracked Links" about="Short links to share. Each one counts its clicks by country." days={days} setDays={setDays} error={error}>
      <Card title="New link">
        <div className="flex gap-2 flex-wrap">
          <input className={input} placeholder="name, e.g. tiktok" value={slug}
            onChange={(e) => setSlug(e.target.value.toLowerCase().replace(/[^a-z0-9_]/g, ''))} />
          <input className={input} placeholder="page on your site" value={path} onChange={(e) => setPath(e.target.value)} />
          <button className="px-4 rounded-[8px] bg-[#FF2B55] text-white text-[13px] font-bold"
            onClick={() => run(api('links', 'POST', { slug, path }).then(() => setSlug('')))}>Create</button>
        </div>
      </Card>
      {links.map((l) => (
        <div key={l.slug}><Card title={`${location.host}/go/${l.slug} → ${l.path}`}>
          <Bars data={l.countries} label={(c) => <Country code={c} />} />
          <div className="flex gap-4 mt-3 text-[12px] font-bold text-[#A1A2A7]">
            <button onClick={() => navigator.clipboard.writeText(`${location.origin}/go/${l.slug}`)}>Copy link</button>
            <button onClick={() => confirm(`Delete /go/${l.slug}?`) && run(api(`links/${l.slug}`, 'DELETE'))}>Delete</button>
          </div>
        </Card></div>
      ))}
    </Page>
  );
}
