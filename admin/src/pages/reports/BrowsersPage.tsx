import ReportPage from '../../components/ReportPage';
import { Brand } from '../../components/Brand';

export default function BrowsersPage() {
  return <ReportPage cell={(n) => <Brand name={n} />} title="Browsers" field="browsers" kind="tree" />;
}
