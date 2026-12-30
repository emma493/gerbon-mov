import { short } from '../lib/format';
import { geoNaturalEarth1, geoPath } from 'd3-geo';
import { feature } from 'topojson-client';
import iso from 'i18n-iso-countries';
import world from 'world-atlas/countries-110m.json';

const shapes = (feature(world as any, (world as any).objects.countries) as any).features;
const projection = geoNaturalEarth1().fitSize([800, 420], { type: 'Sphere' });
const path = geoPath(projection);

type Point = { name: string; n: number; lat?: number | null; lon?: number | null };

export function WorldMap({ rows, cities, label }: { rows: Point[]; cities?: boolean; label: (n: string) => string }) {
  const max = Math.max(1, ...rows.map((r) => r.n));
  const byId = new Map(cities ? [] : rows.map((r) => [iso.alpha2ToNumeric(r.name), r]));
  return (
    <svg viewBox="0 0 800 420" className="w-full" role="img" aria-label="World map of visitors">
      {shapes.map((s: any, i: number) => {
        const row = byId.get(s.id);
        return (
          <path key={i} d={path(s) || ''} stroke="#18181B" strokeWidth={0.5}
            fill={row ? '#FF2B55' : '#2A2A30'} fillOpacity={row ? 0.25 + 0.75 * Math.sqrt(row.n / max) : 1}>
            {row && <title>{`${label(row.name)}: ${short(row.n)}`}</title>}
          </path>
        );
      })}
      {cities && rows.filter((r) => r.name && r.lat != null && r.lon != null).map((r) => {
        const [x, y] = projection([r.lon!, r.lat!])!;
        return (
          <circle key={r.name} cx={x} cy={y} r={3 + 14 * Math.sqrt(r.n / max)} fill="#FF2B55" fillOpacity={0.6}>
            <title>{`${r.name}: ${short(r.n)}`}</title>
          </circle>
        );
      })}
    </svg>
  );
}
