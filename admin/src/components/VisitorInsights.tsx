import { useCallback, useEffect, useMemo, useState, type ReactNode } from 'react';
import { Globe, Loader2, RefreshCw, Smartphone, Users } from 'lucide-react';
import { Bar, BarChart, CartesianGrid, Cell, Pie, PieChart, ResponsiveContainer, Tooltip, XAxis, YAxis } from 'recharts';
import { fetchOnlineNow, fetchVisitorReport, type Counts, type VisitorReport } from '../lib/visitorStats';

const surface = { background: '#1E1F27', border: '1px solid rgba(255,255,255,0.08)' };
const num = (n: number) => Math.round(n).toLocaleString('en-US');
const pct = (a: number, b: number) => (b ? `${Math.round((a / b) * 1000) / 10}%` : '–');
const dshort = (iso: string) =>
  new Date(`${iso}T00:00:00Z`).toLocaleDateString('en-US', { month: 'short', day: 'numeric', timeZone: 'UTC' });

const NAMES: Record<string, string> = {
  facebook_app: 'Facebook app', instagram_app: 'Instagram app', tiktok_app: 'TikTok app', webview: 'Android WebView',
  x: 'X (Twitter)', macos: 'macOS', ios: 'iOS', chromeos: 'ChromeOS', direct: 'Direct / typed', app: 'Other apps',
  uc: 'UC Browser', duckduckgo: 'DuckDuckGo', whatsapp: 'WhatsApp', youtube: 'YouTube', tiktok: 'TikTok',
  home: 'Home (feed)', creator: 'Creator profile', other: 'Other pages',
};
const nice = (k: string) => NAMES[k] || k.replace(/_/g, ' ').replace(/^./, (c) => c.toUpperCase());
const flagOf = (code: string) =>
  /^[A-Z]{2}$/.test(code) && code !== 'ZZ' ? String.fromCodePoint(...[...code].map((c) => 127397 + c.charCodeAt(0))) : '🌐';
let regionNames: Intl.DisplayNames | null = null;
const countryName = (code: string) => {
  if (code === 'ZZ') return 'Unknown';
  try {
    regionNames ||= new Intl.DisplayNames(['en'], { type: 'region' });
    return regionNames.of(code) || code;
  } catch {
    return code;
  }
};
const top = (c: Counts, n: number) => Object.entries(c).sort((a, b) => b[1] - a[1]).slice(0, n);
const DEVICE_COLORS: Record<string, string> = { mobile: '#FF2B55', desktop: '#a78bfa', tablet: '#38bdf8' };

function BarList({ rows, total, color = '#FF2B55' }: { rows: { label: string; value: number }[]; total: number; color?: string }) {
  if (!rows.length || !rows.some((r) => r.value)) return <p className="text-[#8A8B91] text-[13px]">No data yet.</p>;
  const max = Math.max(1, ...rows.map((r) => r.value));
  return (
    <div className="grid gap-2.5">
      {rows.map((r) => (
        <div key={r.label} className="grid grid-cols-[minmax(90px,38%)_1fr_auto] items-center gap-3 text-[13px]">
          <span className="text-[#E1E2E6] truncate" title={r.label}>{r.label}</span>
          <div className="h-1.5 rounded-full bg-white/[0.07] overflow-hidden min-w-0">
            <div className="h-full rounded-full" style={{ width: `${Math.max(2, (r.value / max) * 100)}%`, background: color }} />
          </div>
          <span className="text-[#8A8B91] tabular-nums whitespace-nowrap">{num(r.value)} · {pct(r.value, total)}</span>
        </div>
      ))}
    </div>
  );
}

function Card({ title, children, className = '' }: { title: string; children: ReactNode; className?: string }) {
  return (
    <div className={`rounded-[14px] p-5 min-w-0 ${className}`} style={surface}>
      <h3 className="text-white text-[15px] font-bold mb-3">{title}</h3>
      {children}
    </div>
  );
}

export default function VisitorInsights() {
  const [days, setDays] = useState<7 | 30 | 90>(30);
  const [report, setReport] = useState<VisitorReport | null>(null);
  const [online, setOnline] = useState<number | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');

  const load = useCallback(async () => {
    setLoading(true);
    setError('');
    try {
      setReport(await fetchVisitorReport(days));
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Could not load visitor stats');
    } finally {
      setLoading(false);
    }
  }, [days]);

  useEffect(() => { void load(); }, [load]);

  // "Online now" refreshes every 20 seconds
  useEffect(() => {
    let alive = true;
    const tick = () => fetchOnlineNow().then((n) => alive && setOnline(n)).catch(() => {});
    void tick();
    const t = setInterval(tick, 20000);
    return () => { alive = false; clearInterval(t); };
  }, []);

  const t = report?.totals;
  const countries = useMemo(
    () => (report ? top(report.countries, 15).map(([code, v]) => ({ label: `${flagOf(code)}  ${countryName(code)}`, value: v })) : []),
    [report],
  );
  const deviceRows = useMemo(
    () => (report ? ['mobile', 'desktop', 'tablet'].map((k) => ({ name: k, value: report.devices[k] || 0 })) : []),
    [report],
  );
  const deviceTotal = deviceRows.reduce((a, d) => a + d.value, 0);
  const empty = !!t && t.visitors === 0;

  return (
    <section className="mt-5">
      <div className="flex items-center justify-between gap-3 flex-wrap">
        <div>
          <h2 className="text-white text-[18px] font-extrabold tracking-tight">Website visitors</h2>
          <p className="text-[#8A8B91] text-[12px] mt-0.5">
            Every visit to the site, whether or not a video is played. All days are UTC.
          </p>
        </div>
        <div className="flex items-center gap-2">
          {([7, 30, 90] as const).map((n) => (
            <button
              key={n}
              onClick={() => setDays(n)}
              className="text-[13px] font-bold px-3.5 py-2 rounded-[10px]"
              style={{
                background: n === days ? '#FF2B55' : '#16171D',
                color: n === days ? '#fff' : '#E1E2E6',
                border: '1px solid rgba(255,255,255,0.1)',
              }}
            >
              {n} days
            </button>
          ))}
          <button
            onClick={() => void load()}
            className="p-2.5 rounded-[10px] text-[#E1E2E6] hover:text-white"
            style={{ background: '#16171D', border: '1px solid rgba(255,255,255,0.1)' }}
            title="Refresh"
          >
            {loading ? <Loader2 size={15} className="animate-spin" /> : <RefreshCw size={15} />}
          </button>
        </div>
      </div>

      {error && <p className="mt-3 text-[13px] text-red-400">{error}</p>}

      {/* Online now */}
      <div className="mt-4 rounded-[14px] p-5 flex items-center gap-4" style={surface}>
        <span className="relative flex w-3 h-3 shrink-0">
          <span className="absolute inline-flex w-full h-full rounded-full bg-emerald-400 opacity-60 animate-ping" />
          <span className="relative inline-flex w-3 h-3 rounded-full bg-emerald-400" />
        </span>
        <div>
          <div className="text-[#8A8B91] text-[12px] font-bold uppercase tracking-[0.12em]">Online now (last 3 minutes)</div>
          <div className="text-white text-[28px] font-black tabular-nums leading-tight">{online === null ? '…' : num(online)}</div>
        </div>
        <div className="text-[#8A8B91] text-[12px] ml-auto hidden sm:block">visitors with the site open · refreshes every 20 s</div>
      </div>

      {/* KPI tiles */}
      <div className="mt-3 grid gap-3 grid-cols-2 xl:grid-cols-5">
        {[
          { label: 'Visitors', value: t ? num(t.visitors) : '…', sub: `${days} days · one count per person per day` },
          { label: 'New', value: t ? num(t.newVisitors) : '…', sub: t ? pct(t.newVisitors, t.visitors) + ' of visitors' : '' },
          { label: 'Returning', value: t ? num(t.returningVisitors) : '…', sub: report ? `${Math.round(report.returningRate * 100)}% return rate` : '' },
          { label: 'Page views', value: t ? num(t.pageviews) : '…', sub: report ? `${report.pagesPerVisitor.toFixed(1)} per visitor` : '' },
          { label: 'Installed app (PWA)', value: t ? num(t.pwaVisitors) : '…', sub: t ? pct(t.pwaVisitors, t.visitors) + ' of visitors' : '' },
        ].map((k) => (
          <div key={k.label} className="rounded-[14px] p-5" style={surface}>
            <div className="text-[#8A8B91] text-[12px] font-bold uppercase tracking-[0.12em]">{k.label}</div>
            <div className="text-white text-[24px] font-black mt-2 tabular-nums">{k.value}</div>
            <div className="text-[#8A8B91] text-[12px] mt-0.5 truncate">{k.sub}</div>
          </div>
        ))}
      </div>

      {empty && (
        <p className="mt-3 text-[13px] text-[#8A8B91]">
          No visits recorded yet. Counting starts from the moment the beacon is deployed; nothing is backfilled.
        </p>
      )}

      {report && !empty && (
        <>
          <div className="mt-3 grid gap-3 lg:grid-cols-2">
            <Card title="Visitors per day (new vs returning)">
              <div className="h-[220px]">
                <ResponsiveContainer width="100%" height="100%">
                  <BarChart data={report.series} margin={{ left: -16, right: 4, top: 4 }}>
                    <CartesianGrid stroke="rgba(255,255,255,0.06)" vertical={false} />
                    <XAxis dataKey="date" tickFormatter={dshort} tick={{ fill: '#8A8B91', fontSize: 11 }} axisLine={false} tickLine={false} minTickGap={24} />
                    <YAxis allowDecimals={false} tick={{ fill: '#8A8B91', fontSize: 11 }} axisLine={false} tickLine={false} />
                    <Tooltip
                      labelFormatter={(l) => dshort(String(l))}
                      contentStyle={{ background: '#16171D', border: '1px solid rgba(255,255,255,0.1)', borderRadius: 10, fontSize: 12 }}
                      cursor={{ fill: 'rgba(255,255,255,0.04)' }}
                    />
                    <Bar dataKey="newVisitors" name="New" stackId="v" fill="#34d399" />
                    <Bar dataKey="returningVisitors" name="Returning" stackId="v" fill="#38bdf8" radius={[3, 3, 0, 0]} />
                  </BarChart>
                </ResponsiveContainer>
              </div>
              <div className="flex gap-4 text-[12px] text-[#8A8B91] mt-2">
                <span><i className="inline-block w-2.5 h-2.5 rounded-full mr-1.5" style={{ background: '#34d399' }} />New</span>
                <span><i className="inline-block w-2.5 h-2.5 rounded-full mr-1.5" style={{ background: '#38bdf8' }} />Returning</span>
              </div>
            </Card>
            <Card title="Page views per day">
              <div className="h-[220px]">
                <ResponsiveContainer width="100%" height="100%">
                  <BarChart data={report.series} margin={{ left: -16, right: 4, top: 4 }}>
                    <CartesianGrid stroke="rgba(255,255,255,0.06)" vertical={false} />
                    <XAxis dataKey="date" tickFormatter={dshort} tick={{ fill: '#8A8B91', fontSize: 11 }} axisLine={false} tickLine={false} minTickGap={24} />
                    <YAxis allowDecimals={false} tick={{ fill: '#8A8B91', fontSize: 11 }} axisLine={false} tickLine={false} />
                    <Tooltip
                      labelFormatter={(l) => dshort(String(l))}
                      contentStyle={{ background: '#16171D', border: '1px solid rgba(255,255,255,0.1)', borderRadius: 10, fontSize: 12 }}
                      cursor={{ fill: 'rgba(255,255,255,0.04)' }}
                    />
                    <Bar dataKey="pageviews" name="Page views" fill="#FF2B55" radius={[3, 3, 0, 0]} />
                  </BarChart>
                </ResponsiveContainer>
              </div>
            </Card>
          </div>

          <div className="mt-3 grid gap-3 lg:grid-cols-2">
            <Card title="Countries (visitors)">
              <div className="flex items-center gap-2 text-[#8A8B91] text-[12px] -mt-2 mb-3"><Globe size={13} /> from Cloudflare, not the browser</div>
              <BarList rows={countries} total={t!.visitors} />
            </Card>
            <Card title="Traffic sources">
              <BarList rows={top(report.sources, 10).map(([k, v]) => ({ label: nice(k), value: v }))} total={t!.visitors} color="#38bdf8" />
            </Card>
          </div>

          <div className="mt-3 grid gap-3 lg:grid-cols-3">
            <Card title="Devices">
              <div className="flex items-center gap-4">
                <div className="w-[120px] h-[120px] shrink-0">
                  <ResponsiveContainer width="100%" height="100%">
                    <PieChart>
                      <Pie data={deviceRows} dataKey="value" innerRadius={34} outerRadius={56} stroke="none">
                        {deviceRows.map((d) => <Cell key={d.name} fill={DEVICE_COLORS[d.name]} />)}
                      </Pie>
                    </PieChart>
                  </ResponsiveContainer>
                </div>
                <div className="grid gap-1.5 text-[13px]">
                  {deviceRows.map((d) => (
                    <div key={d.name} className="flex items-center gap-2 text-[#E1E2E6]">
                      <i className="inline-block w-2.5 h-2.5 rounded-full" style={{ background: DEVICE_COLORS[d.name] }} />
                      {nice(d.name)} <span className="text-[#8A8B91] tabular-nums">{num(d.value)} · {pct(d.value, deviceTotal)}</span>
                    </div>
                  ))}
                </div>
              </div>
            </Card>
            <Card title="Browsers">
              <BarList rows={top(report.browsers, 8).map(([k, v]) => ({ label: nice(k), value: v }))} total={t!.visitors} color="#a78bfa" />
            </Card>
            <Card title="Operating systems">
              <BarList rows={top(report.os, 8).map(([k, v]) => ({ label: nice(k), value: v }))} total={t!.visitors} color="#34d399" />
            </Card>
          </div>

          <div className="mt-3">
            <Card title="Pages">
              <BarList
                rows={top(report.pages, 8).map(([k, v]) => ({ label: `${nice(k)} · ${num(report.pageVisitors[k] || 0)} unique`, value: v }))}
                total={t!.pageviews}
              />
            </Card>
          </div>

          <p className="mt-3 text-[#8A8B91] text-[12px] leading-relaxed flex gap-2">
            <Users size={14} className="shrink-0 mt-0.5" />
            <span>
              A visitor is counted once per day, so the same person on two days counts twice in the totals. Returning means
              the browser was first seen on an earlier day (needs the analytics cookie; visitors who block it count as new).
              <Smartphone size={12} className="inline mx-1" />Bots and your own excluded devices are not counted.
            </span>
          </p>
        </>
      )}
    </section>
  );
}
