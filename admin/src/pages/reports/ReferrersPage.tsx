import ReportPage from '../../components/ReportPage';
import { Brand } from '../../components/Brand';

const group = (s: string) =>
  s === 'direct' ? 'direct'
  : /^(google|bing|duckduckgo|yahoo)$/.test(s) ? 'search'
  : /^(facebook|instagram|x|youtube|tiktok|whatsapp|telegram|reddit|linkedin)$/.test(s) ? 'social'
  : 'other';

export default function ReferrersPage() {
  return <ReportPage cell={(n, host) => <Brand name={n} host={host} />} title="Referrers" field="sources" kind="donut" group={group} />;
}
