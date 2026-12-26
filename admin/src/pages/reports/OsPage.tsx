import ReportPage from '../../components/ReportPage';
import { Brand } from '../../components/Brand';

export default function OsPage() {
  return <ReportPage cell={(n) => <Brand name={n} />} title="Operating Systems" field="os" kind="half" />;
}
