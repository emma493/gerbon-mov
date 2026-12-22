// Flags are images: Windows does not draw flag emoji.
import 'flag-icons/css/flag-icons.min.css';

const names = new Intl.DisplayNames(['en'], { type: 'region' });
const valid = (c: string) => /^[A-Z]{2}$/.test(c) && !['ZZ', 'XX', 'T1'].includes(c);

export function countryName(code = '') {
  const c = code.toUpperCase();
  return valid(c) ? names.of(c) || c : 'Unknown';
}
export function Flag({ code = '' }: { code?: string }) {
  const c = code.toUpperCase();
  return valid(c)
    ? <span className={`fi fi-${c.toLowerCase()} rounded-[2px] shrink-0`} aria-hidden="true" />
    : <span aria-hidden="true">🌐</span>;
}
export function Country({ code }: { code?: string }) {
  return <span className="inline-flex items-center gap-2"><Flag code={code} />{countryName(code)}</span>;
}
