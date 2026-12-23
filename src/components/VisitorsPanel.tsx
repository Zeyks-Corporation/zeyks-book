import React, { useCallback, useEffect, useState } from 'react';
import { cloud } from '../lib/firebase';
import { Button, Callout } from './ui';

interface Day { date: string; visitors: number; views: number }
interface VisitRow {
  id: string; ip: string; provider: string | null; city: string | null; country: string | null;
  views: number; first_page: string; last_at: string;
}
interface Visits { today: string; days: Day[]; rows: VisitRow[]; more: boolean }

const CARD = 'bg-white/90 border border-[var(--separator)] rounded-[14px]';
const TH = 'px-4 py-3 font-semibold';
const TD = 'px-4 py-3';

const when = (iso: string) => new Date(iso).toLocaleString('en-GB', {
  timeZone: 'Asia/Kathmandu', day: 'numeric', month: 'short', hour: 'numeric', minute: '2-digit', hour12: true,
});
const dayName = (date: string) => new Date(`${date}T00:00:00Z`).toLocaleDateString('en-GB', {
  timeZone: 'UTC', weekday: 'short', day: 'numeric', month: 'short', year: 'numeric',
});
function countryName(code: string): string {
  try { return new Intl.DisplayNames(['en'], { type: 'region' }).of(code) ?? code; } catch { return code; }
}
const place = (row: VisitRow) => [row.city, row.country && countryName(row.country)].filter(Boolean).join(', ') || 'Unknown';

/** Staff only: how many people came (`visitors`), or from which addresses (`addresses`). */
export const VisitorsPanel: React.FC<{ show: 'visitors' | 'addresses' }> = ({ show }) => {
  const [data, setData] = useState<Visits | null>(null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const load = useCallback(async (before?: string) => {
    setLoading(true);
    setError(null);
    const result = await cloud.rpc('read_visits', before ? { p_before: before } : {});
    setLoading(false);
    if (result.error) { setError(result.error.message); return; }
    const next = result.data as Visits;
    setData((now) => (before && now ? { ...next, rows: [...now.rows, ...next.rows] } : next));
  }, []);
  useEffect(() => { void load(); }, [load]);

  if (!data) {
    return error
      ? <Callout tone="error">{error}</Callout>
      : <p className={`${CARD} p-6 text-center text-[14px]`}>Loading…</p>;
  }

  if (show === 'visitors') {
    const since = (count: number) => new Date(Date.parse(data.today) - (count - 1) * 86_400_000).toISOString().slice(0, 10);
    const total = (count: number) => data.days.filter((day) => day.date >= since(count))
      .reduce((sum, day) => ({ visitors: sum.visitors + day.visitors, views: sum.views + day.views }), { visitors: 0, views: 0 });
    return (
      <div className="space-y-6">
        <dl className="grid gap-3 sm:grid-cols-3">
          {([['Today', 1], ['Last 7 days', 7], ['Last 30 days', 30]] as const).map(([label, count]) => (
            <div key={label} className={`${CARD} p-5`}>
              <dt className="text-[13px] text-[var(--label-secondary)]">{label}</dt>
              <dd className="mt-1 text-[28px] font-bold tabular-nums">{total(count).visitors.toLocaleString()}</dd>
              <dd className="text-[13px] text-[var(--label-secondary)]">{total(count).views.toLocaleString()} pages opened</dd>
            </div>
          ))}
        </dl>
        <p className="text-[13px] text-[var(--label-secondary)]">
          One internet connection counts as one visitor a day, so people sharing a Wi-Fi count together and a person who
          comes back tomorrow counts again. Known bots are left out.
        </p>
        <div className={`${CARD} overflow-x-auto`}>
          <table className="w-full text-[14px]">
            <thead><tr className="border-b border-[var(--separator)] text-left text-[12px] uppercase text-[var(--label-tertiary)]">
              <th scope="col" className={TH}>Day</th><th scope="col" className={`${TH} text-right`}>Visitors</th><th scope="col" className={`${TH} text-right`}>Pages opened</th>
            </tr></thead>
            <tbody>
              {data.days.length === 0 && <tr><td colSpan={3} className="px-4 py-6 text-center">No visits counted yet.</td></tr>}
              {data.days.map((day) => <tr key={day.date} className="border-b border-[var(--separator)] last:border-0">
                <td className={TD}>{dayName(day.date)}</td>
                <td className={`${TD} text-right tabular-nums`}>{day.visitors.toLocaleString()}</td>
                <td className={`${TD} text-right tabular-nums`}>{day.views.toLocaleString()}</td>
              </tr>)}
            </tbody>
          </table>
        </div>
      </div>
    );
  }

  return (
    <div className="space-y-4">
      <p className="text-[13px] text-[var(--label-secondary)]">
        One row for each address on each day, newest first, in Nepal time. The place is a rough guess from the address.
        Rows are removed after 30 days.
      </p>
      {error && <Callout tone="error">{error}</Callout>}
      <div className={`${CARD} overflow-x-auto`}>
        <table className="w-full min-w-[860px] text-[14px]">
          <thead><tr className="border-b border-[var(--separator)] text-left text-[12px] uppercase text-[var(--label-tertiary)]">
            <th scope="col" className={TH}>IP address</th><th scope="col" className={TH}>Internet provider</th><th scope="col" className={TH}>Place</th>
            <th scope="col" className={TH}>First page</th><th scope="col" className={`${TH} text-right`}>Pages</th><th scope="col" className={TH}>Last seen</th>
          </tr></thead>
          <tbody>
            {data.rows.length === 0 && <tr><td colSpan={6} className="px-4 py-6 text-center">No visits counted yet.</td></tr>}
            {data.rows.map((row) => <tr key={row.id} className="border-b border-[var(--separator)] last:border-0">
              <td className={`${TD} max-w-[220px] break-all font-medium tabular-nums`}>{row.ip}</td>
              <td className={TD}>{row.provider ?? 'Unknown'}</td>
              <td className={TD}>{place(row)}</td>
              <td className={TD}>{row.first_page === '/' ? 'Home' : row.first_page}</td>
              <td className={`${TD} text-right tabular-nums`}>{row.views}</td>
              <td className={`${TD} whitespace-nowrap`}>{when(row.last_at)}</td>
            </tr>)}
          </tbody>
        </table>
      </div>
      {data.more && <div className="flex justify-center">
        <Button onClick={() => void load(data.rows[data.rows.length - 1]?.last_at)} disabled={loading}>{loading ? 'Loading…' : 'Show more'}</Button>
      </div>}
    </div>
  );
};
