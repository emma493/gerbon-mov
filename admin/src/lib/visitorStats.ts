// Reads the visitor counters written by the Worker (worker/analytics.js).
//   analytics/{YYYY-MM-DD}_{0..3}  daily counters, 4 shards per day (added together here)
//   presence/{visitorHash}         one small doc per visitor, refreshed by pings ("online now")
// All days are UTC. Nothing here writes to Firestore.
import { collection, getCountFromServer, getDocs, query, where } from 'firebase/firestore';
import { db } from './firebase';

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
  const dates = Array.from({ length: days }, (_, i) => dayOf(new Date(Date.now() - (days - 1 - i) * 864e5)));
  const snap = await getDocs(query(collection(db, 'analytics'), where('day', '>=', dates[0])));

  // Add the shards of each day together
  const perDay: Record<string, Record<string, number>> = {};
  const maps: Record<string, Counts> = Object.fromEntries(MAPS.map((m) => [m, {}]));
  for (const docSnap of snap.docs) {
    const r = docSnap.data();
    const d = (perDay[r.day as string] ||= {});
    for (const f of SCALARS) d[f] = (d[f] || 0) + (typeof r[f] === 'number' ? r[f] : 0);
    for (const m of MAPS) addCounts(maps[m], r[m]);
  }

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
  const since = new Date(Date.now() - ONLINE_SECONDS * 1000);
  const snap = await getCountFromServer(query(collection(db, 'presence'), where('seen', '>=', since)));
  return snap.data().count;
}
