import ReportPage from '../../components/ReportPage';
import { Brand } from '../../components/Brand';

export default function ReferrersPage() {
  return <ReportPage cell={(n, host) => <Brand name={n} host={host} />} title="Referrers" field="sources" kind="donut" />
}
