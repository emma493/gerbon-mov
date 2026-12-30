# Favicons for every referrer

## Rules for opencode
- Make only the changes below. Keep CRLF line endings. No new packages, no database changes.
- Each **Find** block is exact and works before or after `update.md`. If one does not match, stop and report it.
- Do not edit `vidadmins/` by hand.

## Result
- Big brands keep their built-in logos.
- Other sites show their favicon (from DuckDuckGo), or their first letter if they have none.
- `Direct` shows a link icon and `Pwa app` a phone icon.

## Changes

### `admin/src/components/Brand.tsx`

**Find**
```tsx
} from 'simple-icons';
```
**Replace with**
```tsx
} from 'simple-icons';
import { useState } from 'react';
import { Link2, Smartphone } from 'lucide-react';
```

**Find**
```tsx
export function Brand({ name }: { name: string }) {
```
**Replace with**
```tsx
const FIXED: Record<string, typeof Link2> = { direct: Link2, pwa_app: Smartphone };

// The site's own icon, from DuckDuckGo. Shows the letter if there is none.
function Favicon({ host, letter }: { host?: string; letter: string }) {
  const [failed, setFailed] = useState('');
  if (!host || failed === host || !/^[a-z0-9.-]+\.[a-z0-9-]{2,}$/i.test(host)) {
    return <span className="w-[14px] shrink-0 text-center text-[11px] text-[#8B8B94]">{letter}</span>;
  }
  return (
    <img src={`https://icons.duckduckgo.com/ip3/${host}.ico`} alt="" width={14} height={14} loading="lazy"
      referrerPolicy="no-referrer" onError={() => setFailed(host)} className="w-[14px] h-[14px] shrink-0 rounded-[3px]" />
  );
}

export function Brand({ name, host }: { name: string; host?: string }) {
  const Fixed = FIXED[name];
```

**Find**
```tsx
      ) : (
        <span className="w-[14px] text-center text-[11px] text-[#8B8B94]">{text[0]}</span>
      )}
```
**Replace with**
```tsx
      ) : Fixed ? (
        <Fixed size={14} className="text-[#8B8B94]" aria-hidden="true" />
      ) : (
        <Favicon host={host} letter={text[0]} />
      )}
```

### `admin/src/components/ReportPage.tsx`

**Find**
```tsx
cell?: (n: string) => ReactNode;
```
**Replace with**
```tsx
cell?: (n: string, host?: string) => ReactNode;
```

**Find**
```tsx
cell={cell || label}
```
**Replace with**
```tsx
cell={cell ? (n) => cell(n, (raw as (Row & { host?: string })[]).find((r) => r.name === n)?.host) : label}
```

### `admin/src/pages/reports/ReferrersPage.tsx`

**Find**
```tsx
cell={(n) => <Brand name={n} />}
```
**Replace with**
```tsx
cell={(n, host) => <Brand name={n} host={host} />}
```

### `worker/api.js`

**Find**
```js
const extra = col === "cities" ? ", AVG(lat) AS lat, AVG(lon) AS lon" : "";
```
**Replace with**
```js
const extra = col === "cities" ? ", AVG(lat) AS lat, AVG(lon) AS lon"
      : col === "sources" ? ", MAX(referrer) AS host" : "";
```

## Verify and deploy
```bash
npm --prefix admin run build
node --check worker/api.js
npx wrangler deploy
```
Then reload the Referrers page: `offerwall.me` and other sites should show icons or a letter, never a broken image.
