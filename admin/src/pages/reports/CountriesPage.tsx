import ReportPage from '../../components/ReportPage';
import { Country, countryName } from '../../components/Flag';

export default function CountriesPage() {
  return <ReportPage title="Countries" field="countries" kind="donut" label={countryName} cell={(c) => <Country code={c} />} />;
}
