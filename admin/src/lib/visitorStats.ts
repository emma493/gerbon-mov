// Reads the visitor counters written by the Worker (worker/analytics.js)
// via the Worker API (Turso backend). All days are UTC. Nothing here writes
// to the database.
import { api } from './api';

export const ONLINE_SECONDS = 180;

export type Counts = Record<string, number>;

export interface VisitorDay {
  date: string;
  visitors: number;
  newVisitors: number;
  returningVisitors: number;
  pwaVisitors: number;
  pageviews: number;
}

export interface VisitorReport {
  days: number;
  series: VisitorDay[];
  totals: Omit<VisitorDay, 'date'>;
  returningRate: number;
  pagesPerVisitor: number;
  countries: Counts;
  devices: Counts;
  browsers: Counts;
  os: Counts;
  sources: Counts;
  pages: Counts;
  pageVisitors: Counts;
}

const SCALARS = ['visitors', 'newVisitors', 'returningVisitors', 'pwaVisitors', 'pageviews'] as const;
const MAPS = ['countries', 'devices', 'browsers', 'os', 'sources', 'pages', 'pageVisitors'] as const;

const dayOf = (d: Date) => d.toISOString().slice(0, 10);

function addCounts(into: Counts, from: unknown) {
  if (!from || typeof from !== 'object') return;
  for (const [k, v] of Object.entries(from as Record<string, unknown>)) {
    if (typeof v === 'number') into[k] = (into[k] || 0) + v;
  }
}

export async function fetchVisitorReport(days: number): Promise<VisitorReport> {
  const since = dayOf(new Date(Date.now() - (days - 1) * 864e5));
  const data = await api<Record<string, VisitorDay[]>>(`stats?since=${since}`);
  if (!data) {
    return {
      days,
      series: [],
      totals: { visitors: 0, newVisitors: 0, returningVisitors: 0, pwaVisitors: 0, pageviews: 0 },
      returningRate: 0,
      pagesPerVisitor: 0,
      countries: {},
      devices: {},
      browsers: {},
      os: {},
      sources: {},
      pages: {},
      pageVisitors: {},
    };
  }

  const perDay: Record<string, Record<string, number>> = {};
  const maps: Record<string, Counts> = Object.fromEntries(MAPS.map((m) => [m, {}]));

  for (const dayRows of Object.values(data)) {
    for (const r of dayRows) {
      const d = (perDay[r.date] ||= {});
      for (const f of SCALARS) d[f] = (d[f] || 0) + (typeof r[f] === 'number' ? r[f] : 0);
      for (const m of MAPS) addCounts(maps[m], r[m]);
    }
  }

  const dates = Array.from({ length: days }, (_, i) => dayOf(new Date(Date.now() - (days - 1 - i) * 864e5)));
  const series: VisitorDay[] = dates.map((date) => {
    const d = perDay[date] || {};
    return {
      date,
      visitors: d.visitors || 0,
      newVisitors: d.newVisitors || 0,
      returningVisitors: d.returningVisitors || 0,
      pwaVisitors: d.pwaVisitors || 0,
      pageviews: d.pageviews || 0,
    };
  });
  const totals = Object.fromEntries(SCALARS.map((f) => [f, series.reduce((n, r) => n + r[f], 0)])) as VisitorReport['totals'];

  return {
    days,
    series,
    totals,
    returningRate: totals.visitors ? totals.returningVisitors / totals.visitors : 0,
    pagesPerVisitor: totals.visitors ? totals.pageviews / totals.visitors : 0,
    countries: maps.countries,
    devices: maps.devices,
    browsers: maps.browsers,
    os: maps.os,
    sources: maps.sources,
    pages: maps.pages,
    pageVisitors: maps.pageVisitors,
  };
}

/** Visitors seen in the last 3 minutes. */
export async function fetchOnlineNow(): Promise<number> {
  const data = await api<{ online: number }>('online');
  return data?.online || 0;
}
