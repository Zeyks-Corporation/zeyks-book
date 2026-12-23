import React, { useEffect, useMemo, useState } from 'react';
import { Bar, CartesianGrid, ComposedChart, Line, LineChart, ResponsiveContainer, Tooltip, XAxis, YAxis } from 'recharts';
import { ArrowRight, Package } from 'lucide-react';
import { DateRange } from '../types';
import { Books } from '../state/useBooks';
import { AccountingEngine } from '../services/accountingEngine';
import { Badge, Button, Callout, DualDate, EmptyState, Money } from './ui';
import { PeriodPicker } from './PeriodPicker';
import { formatCompactNpr, formatNpr, round2 } from '../lib/money';
import { addDays, adToBs, BS_MONTHS } from '../lib/nepaliDate';
import { outstandingParties, PartyBalanceList } from '../services/reportData';
import { listStockRows, summariseStock } from '../services/inventoryService';
import type { InventoryStockRow } from '../types';
import { planOfRole, ROLE_LABEL, type AppRole } from '../lib/roles';
import { UpgradePlansSection } from './UpgradeViews';

/**
 * One side of the party rollup: the biggest balances, the true total, and how
 * many are not shown. Every figure comes from `outstandingByParty`, which sums
 * each party's outstanding documents — no arithmetic happens here.
 */
const PartyBalances: React.FC<{
  title: string; list: PartyBalanceList; empty: string; symbol: string;
}> = ({ title, list, empty, symbol }) => (
  <div className="rounded-[14px] border border-[var(--separator)] bg-white/90 p-4">
    <div className="flex items-baseline justify-between gap-3 mb-2">
      <p className="text-[13px] font-semibold text-[var(--label)]">{title}</p>
      <Money value={list.total} symbol={symbol} size="sm" />
    </div>
    {list.rows.length === 0 ? (
      <p className="text-[12px] text-[var(--label-tertiary)]">{empty}</p>
    ) : (
      <ul className="space-y-1.5">
        {list.rows.map((row) => (
          <li key={row.id} className="flex items-baseline justify-between gap-3 text-[13px]">
            <span className="truncate text-[var(--label)]">{row.name}</span>
            <Money value={row.amount} symbol={symbol} size="sm" />
          </li>
        ))}
        {list.hidden > 0 && (
          <li className="text-[12px] text-[var(--label-tertiary)]">and {list.hidden} more</li>
        )}
      </ul>
    )}
  </div>
);

/** Beyond this many days the chart shows months, not days. */
const MONTHLY_FROM_DAYS = 62;

function monthLabel(iso: string, calendar: 'BS' | 'AD'): string {
  if (calendar === 'BS') {
    const { year, month } = adToBs(iso);
    return `${BS_MONTHS[month - 1]} ${year}`;
  }
  return new Date(`${iso}T00:00:00Z`).toLocaleDateString('en-GB', { timeZone: 'UTC', month: 'short', year: 'numeric' });
}

const SERIES = [
  { name: 'Revenue', colour: 'var(--accent)' }, { name: 'Expenses', colour: '#A8B5C2' }, { name: 'Profit', colour: '#B45309' },
];
const AXIS = { fontSize: 11, fill: 'var(--label-secondary)' };
const HEADING = 'text-[15px] font-semibold text-[var(--label)]';
const CARD = 'rounded-[14px] border border-[var(--separator)] bg-white/90';

export const DashboardView: React.FC<{
  books: Books; range: DateRange; onRangeChange: (r: DateRange) => void;
  calendar: 'BS' | 'AD'; onQuickAction: (k: 'sale' | 'purchase' | 'expense' | 'payment') => void;
  canWrite?: boolean;
  onGoToHealth: () => void;
  onGoToInventory?: () => void;
  onGoToTools?: () => void;
  hideHealthBanner?: boolean;
  /** Signed-in role — drives the "your plan / upgrade" card. */
  role?: AppRole;
  onPickPlan?: (plan: 'plus' | 'premium') => void;
}> = ({ books, range, onRangeChange, calendar, onQuickAction, canWrite = true, onGoToHealth, onGoToInventory, onGoToTools, hideHealthBanner = false, role, onPickPlan }) => {
  const {
    accounts, journalEntries, sales, purchases, expenses, payments, business, integrityIssues,
    customers, suppliers, receivableByCustomer, payableBySupplier,
  } = books;
  const symbol = business.currencySymbol;

  const metrics = useMemo(
    () => AccountingEngine.getDashboardMetrics(accounts, journalEntries, { sales, purchases, expenses, payments }, range),
    [accounts, journalEntries, sales, purchases, expenses, payments, range],
  );

  const errors = integrityIssues.filter((i) => i.severity === 'ERROR');

  const owedByCustomers = useMemo(
    () => outstandingParties(receivableByCustomer, customers),
    [receivableByCustomer, customers],
  );
  const owedBySuppliers = useMemo(
    () => outstandingParties(payableBySupplier, suppliers),
    [payableBySupplier, suppliers],
  );

  /**
   * The trend is built from journal entries, so the line and the headline
   * figures come from the same source.
   */
  const trend = useMemo(() => {
    const inRange = AccountingEngine.inPeriod(journalEntries, range);
    if (inRange.length === 0) return { byMonth: false, points: [] };

    const revenueIds = new Set(accounts.filter((a) => a.type === 'REVENUE').map((a) => a.id));
    const expenseIds = new Set(accounts.filter((a) => a.type === 'EXPENSE').map((a) => a.id));
    const byDate = new Map<string, { revenue: number; expenses: number }>();

    for (const entry of inRange) {
      const bucket = byDate.get(entry.transactionDate) ?? { revenue: 0, expenses: 0 };
      for (const line of entry.lines) {
        if (revenueIds.has(line.accountId)) bucket.revenue += line.credit - line.debit;
        if (expenseIds.has(line.accountId)) bucket.expenses += line.debit - line.credit;
      }
      byDate.set(entry.transactionDate, bucket);
    }

    // A long period reads better by month, in whichever calendar is in use.
    const out: { date: string; Revenue: number; Expenses: number; Profit: number }[] = [];
    const span = Math.round((Date.parse(range.to) - Date.parse(range.from)) / 86_400_000);
    const byMonth = span > MONTHLY_FROM_DAYS;
    // "Since you started" opens in 1943; begin at the first entry instead.
    const first = [...byDate.keys()].reduce((a, b) => (a < b ? a : b));
    for (let d = byMonth && first > range.from ? first : range.from; d <= range.to; d = addDays(d, 1)) {
      const label = byMonth ? monthLabel(d, calendar) : d;
      let row = out[out.length - 1];
      if (row?.date !== label) { row = { date: label, Revenue: 0, Expenses: 0, Profit: 0 }; out.push(row); }
      const bucket = byDate.get(d);
      if (!bucket) continue;
      row.Revenue = round2(row.Revenue + bucket.revenue);
      row.Expenses = round2(row.Expenses + bucket.expenses);
      row.Profit = round2(row.Revenue - row.Expenses);
    }
    return { byMonth, points: out };
  }, [journalEntries, accounts, range, calendar]);

  const hasActivity = metrics.revenue !== 0 || metrics.netProfit !== 0 || metrics.recentTransactions.length > 0;

  const kpis = [
    { label: 'Revenue', value: metrics.revenue, hint: 'Net of VAT' },
    { label: 'Gross profit', value: metrics.grossProfit, hint: 'Revenue less cost of sales' },
    { label: 'Operating expenses', value: metrics.operatingExpenses, hint: 'Excludes cost of sales' },
    { label: 'Net profit', value: metrics.netProfit, hint: 'For the selected period' },
  ];

  const tooltip = (
    <Tooltip cursor={{ fill: 'var(--fill-secondary)', fillOpacity: 0.35 }}
      contentStyle={{ fontSize: 12, borderRadius: 10, border: '1px solid var(--separator)', backgroundColor: 'var(--bg-tertiary)', color: 'var(--label)' }}
      formatter={(value) => formatNpr(Number(value ?? 0), symbol)} />
  );

  const positions = [
    { label: 'Cash in hand', value: metrics.cashBalance },
    { label: 'Bank', value: metrics.bankBalance },
    { label: 'eSewa + Khalti', value: metrics.walletBalance },
    { label: 'Receivable', value: metrics.accountsReceivable },
    { label: 'Payable', value: metrics.accountsPayable },
    { label: 'VAT due', value: metrics.vatPayable },
    ...(business.trackInventory ? [{ label: 'Inventory', value: metrics.inventoryValue }] : []),
  ];

  return (
    <div className="max-w-6xl mx-auto py-6 px-4 sm:px-6 space-y-6 text-[var(--label)]">
      {errors.length > 0 && !hideHealthBanner && (
        <Callout tone="error">
          <div className="flex items-center justify-between gap-3">
            <span>
              {errors.length === 1 ? 'One problem needs attention' : `${errors.length} problems need attention`} before
              these figures can be relied on.
            </span>
            <Button variant="danger" onClick={onGoToHealth}>Review</Button>
          </div>
        </Callout>
      )}

      <PeriodPicker value={range} onChange={onRangeChange} fiscalStartMonth={business.fiscalYearStartMonth} calendar={calendar} />

      <section aria-label="Performance">
        <dl className="grid grid-cols-2 gap-3 lg:grid-cols-4">
          {kpis.map((k) => (
            <div key={k.label} className={`${CARD} min-w-0 px-3 py-3.5 sm:px-4`}>
              <dt className="text-[13px] text-[var(--label-secondary)]">{k.label}</dt>
              <dd className="mt-1"><Money value={k.value} symbol={symbol} size="xl" /></dd>
              <dd className="mt-1 text-[12px] text-[var(--label-tertiary)]">{k.hint}</dd>
            </div>
          ))}
        </dl>
      </section>

      <div className="grid gap-3 lg:grid-cols-[minmax(0,1fr)_300px]">
        <section aria-label="Trend" className={`${CARD} min-w-0 p-4`}>
          <div className="flex flex-wrap items-center justify-between gap-x-4 gap-y-1">
            <h2 className={HEADING}>Revenue and expenses</h2>
            <ul className="flex gap-4 text-[12px] text-[var(--label-secondary)]">
              {SERIES.map(({ name, colour }) => (
                <li key={name} className="flex items-center gap-1.5">
                  <span aria-hidden="true" className="h-2 w-2 rounded-full" style={{ backgroundColor: colour }} />{name}
                </li>
              ))}
            </ul>
          </div>
          {trend.points.length > 0 && (trend.byMonth || trend.points.length > 1) ? (
            <div className="mt-3 h-64 lg:h-[290px]">
              <ResponsiveContainer width="100%" height="100%">
                {trend.byMonth ? (
                  <ComposedChart data={trend.points} margin={{ top: 8, right: 4, bottom: 0, left: 0 }} barGap={3} barCategoryGap="28%">
                    <CartesianGrid stroke="var(--separator)" strokeOpacity={0.5} vertical={false} />
                    <XAxis dataKey="date" tick={AXIS} tickLine={false} axisLine={false} interval={trend.points.length > 6 ? 'preserveStartEnd' : 0} tickFormatter={(d: string) => d.split(' ')[0] ?? d} />
                    <YAxis tick={AXIS} tickLine={false} axisLine={false} width={48} tickFormatter={formatCompactNpr} />
                    {tooltip}
                    <Bar dataKey="Revenue" fill="var(--accent)" radius={[4, 4, 0, 0]} maxBarSize={34} isAnimationActive={false} />
                    <Bar dataKey="Expenses" fill="#A8B5C2" radius={[4, 4, 0, 0]} maxBarSize={34} isAnimationActive={false} />
                    <Line type="linear" dataKey="Profit" stroke="#B45309" strokeWidth={2} dot={{ r: 3, fill: '#B45309', strokeWidth: 0 }} isAnimationActive={false} />
                  </ComposedChart>
                ) : (
                  <LineChart data={trend.points} margin={{ top: 8, right: 8, bottom: 0, left: 0 }}>
                    <CartesianGrid stroke="var(--separator)" strokeOpacity={0.5} vertical={false} />
                    <XAxis dataKey="date" tick={AXIS} tickLine={false} axisLine={false} minTickGap={28} tickFormatter={(d: string) => d.slice(5)} />
                    <YAxis tick={AXIS} tickLine={false} axisLine={false} width={48} tickFormatter={formatCompactNpr} />
                    {tooltip}
                    <Line type="linear" dataKey="Revenue" stroke="var(--accent)" strokeWidth={2} dot={false} />
                    <Line type="linear" dataKey="Expenses" stroke="#A8B5C2" strokeWidth={2} dot={false} />
                    <Line type="linear" dataKey="Profit" stroke="#B45309" strokeWidth={2} dot={false} />
                  </LineChart>
                )}
              </ResponsiveContainer>
            </div>
          ) : (
            <EmptyState title="Nothing recorded in this period yet."
              action={canWrite && <Button variant="primary" onClick={() => onQuickAction('sale')}>Record a sale</Button>} />
          )}
        </section>

        <section aria-label="Position" className={`${CARD} p-4`}>
          <h2 className={HEADING}>Where you stand today</h2>
          <dl className="mt-2 divide-y divide-[var(--separator)]">
            {positions.map((p) => (
              <div key={p.label} className="flex items-baseline justify-between gap-3 py-2">
                <dt className="text-[13px] text-[var(--label-secondary)]">{p.label}</dt>
                <dd><Money value={p.value} symbol={symbol} /></dd>
              </div>
            ))}
          </dl>
        </section>
      </div>

      <section aria-label="Outstanding by party">
        <h2 className={`${HEADING} mb-3`}>Who owes you, and whom you owe</h2>
        <div className="grid gap-3 sm:grid-cols-2">
          <PartyBalances title="Owed to you" list={owedByCustomers} symbol={symbol}
            empty="No customer owes anything right now." />
          <PartyBalances title="You owe" list={owedBySuppliers} symbol={symbol}
            empty="No supplier is waiting to be paid." />
        </div>
        <p className="text-[11px] text-[var(--label-tertiary)] mt-2">
          Each party's balance is the sum of their unsettled invoices or bills, so it comes from the same
          settlements the ledger does — a disagreement between the two is reported under Data health.
        </p>
      </section>

      {business.trackInventory && onGoToInventory && (
        <InventorySummarySection businessId={business.id} symbol={symbol} onGoToInventory={onGoToInventory} />
      )}

      {role === 'premium' && onGoToTools && (
        <section aria-label="Premium tools">
          <div className="flex items-end justify-between gap-4 mb-3">
            <div>
              <h2 className="text-xs font-medium uppercase tracking-wider text-[var(--label-secondary)]">Premium tools</h2>
              <p className="mt-1 text-[13px] text-[var(--label-tertiary)]">Plan and review your books without changing posted records.</p>
            </div>
            <Button variant="secondary" onClick={onGoToTools}>Open tools <ArrowRight size={13} aria-hidden="true" /></Button>
          </div>
          <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
            {[
              ['Budgets', 'Compare account plans with posted activity.'],
              ['Bank reconciliation', 'Match statement lines to ledger entries.'],
              ['Recurring invoices', 'Schedule repeat sales and post each due invoice.'],
              ['Attachments', 'Keep small supporting files with your business.'],
              ['Fixed assets', 'Track assets and post straight-line depreciation.'],
            ].map(([title, detail]) => (
              <button key={title} type="button" onClick={onGoToTools}
                className="rounded-lg border border-[var(--separator)] bg-white/90 p-3 text-left hover:border-[var(--accent)]">
                <span className="block text-[14px] font-semibold text-[var(--label)]">{title}</span>
                <span className="mt-1 block text-[12px] text-[var(--label-secondary)]">{detail}</span>
              </button>
            ))}
          </div>
        </section>
      )}

      <section aria-label="Recent activity">
        <h2 className={`${HEADING} mb-3`}>Recent activity</h2>
        {hasActivity && metrics.recentTransactions.length > 0 ? (
          <div className="overflow-x-auto border border-[var(--separator)] rounded-lg bg-white/90">
            <table className="w-full text-xs">
              <thead className="bg-[var(--fill-secondary)] text-[var(--label-secondary)] border-b border-[var(--separator)]">
                <tr>
                  <th scope="col" className="py-2.5 px-3 text-left font-semibold">Date</th>
                  <th scope="col" className="py-2.5 px-3 text-left font-semibold">Type</th>
                  <th scope="col" className="py-2.5 px-3 text-left font-semibold">Detail</th>
                  <th scope="col" className="py-2.5 px-3 text-left font-semibold">Status</th>
                  <th scope="col" className="py-2.5 px-3 text-right font-semibold">Amount</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[var(--separator)]">
                {metrics.recentTransactions.map((t) => (
                  <tr key={t.id} className={t.voided ? 'text-[var(--label-tertiary)] line-through' : 'text-[var(--label)]'}>
                    <td className="py-2.5 px-3"><DualDate iso={t.date} calendar={calendar} /></td>
                    <td className="py-2.5 px-3 font-medium">{t.type}</td>
                    <td className="py-2.5 px-3 text-[var(--label-secondary)]">{t.description}</td>
                    <td className="py-2.5 px-3">
                      <Badge tone={t.voided ? 'neutral' : t.status === 'PAID' || t.status === 'COMPLETED' ? 'green'
                        : t.status === 'UNPAID' ? 'rose' : 'amber'}>
                        {t.status.replace('_', ' ').toLowerCase()}
                      </Badge>
                    </td>
                    <td className="py-2.5 px-3 text-right"><Money value={t.amount} symbol={symbol} size="sm" /></td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        ) : (
          <EmptyState title="No activity in this period." />
        )}
      </section>

      {planOfRole(role) && (
        <section aria-label="Your plan">
          <h2 className="text-xs font-medium uppercase tracking-wider text-[var(--label-secondary)] mb-3">
            Your plan — {ROLE_LABEL[role as 'plus' | 'premium']}
          </h2>
          <UpgradePlansSection role={role} onPickPlan={onPickPlan} />
        </section>
      )}
    </div>
  );
};

/**
 * Inventory summary cards on the dashboard. Loads stock rows once per
 * business and renders the four most useful totals: stock value, active
 * items, on-hand quantity, and low-stock count. Gated on trackInventory
 * by the parent, so this only renders for businesses that have opted in.
 */
const InventorySummarySection: React.FC<{
  businessId: string; symbol: string; onGoToInventory: () => void;
}> = ({ businessId, symbol, onGoToInventory }) => {
  const [rows, setRows] = useState<InventoryStockRow[]>([]);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    let cancelled = false;
    setLoading(true);
    void listStockRows(businessId, { includeArchived: false }).then(({ rows: r, error }) => {
      if (cancelled) return;
      if (!error) setRows(r);
      setLoading(false);
    });
    return () => { cancelled = true; };
  }, [businessId]);

  const summary = useMemo(() => summariseStock(rows, { activeOnly: true }), [rows]);

  return (
    <section aria-label="Inventory">
      <div className="flex items-center justify-between mb-3">
        <h2 className="text-xs font-medium uppercase tracking-wider text-[var(--label-secondary)]">
          <Package size={13} className="inline mr-1.5 -mt-0.5" aria-hidden="true" /> Inventory snapshot
        </h2>
        <button
          type="button" onClick={onGoToInventory}
          className="inline-flex items-center gap-1 text-[13px] font-medium text-[var(--accent)] hover:underline">
          View inventory <ArrowRight size={12} aria-hidden="true" />
        </button>
      </div>
      <div className="grid grid-cols-2 sm:grid-cols-4 gap-4">
        <div className="rounded-lg border border-[var(--separator)] bg-white/90 px-3 py-2.5">
          <p className="text-[11px] font-medium text-[var(--label-secondary)] mb-0.5">Stock value</p>
          {loading
            ? <p className="text-[13px] text-[var(--label-tertiary)]">…</p>
            : <Money value={summary.totalStockValue} symbol={symbol} />}
        </div>
        <div className="rounded-lg border border-[var(--separator)] bg-white/90 px-3 py-2.5">
          <p className="text-[11px] font-medium text-[var(--label-secondary)] mb-0.5">Active items</p>
          <p className="text-[15px] font-medium tabular-nums">{summary.activeItems}</p>
        </div>
        <div className="rounded-lg border border-[var(--separator)] bg-white/90 px-3 py-2.5">
          <p className="text-[11px] font-medium text-[var(--label-secondary)] mb-0.5">On hand</p>
          <p className="text-[15px] font-medium tabular-nums">{summary.totalOnHand.toLocaleString('en-NP', { maximumFractionDigits: 2 })}</p>
        </div>
        <div className="rounded-lg border border-[var(--separator)] bg-white/90 px-3 py-2.5">
          <p className="text-[11px] font-medium text-[var(--label-secondary)] mb-0.5">Low / out of stock</p>
          <p className={`text-[15px] font-medium tabular-nums ${summary.outOfStockCount > 0 ? 'text-[var(--destructive)]' : summary.lowStockCount > 0 ? 'text-[var(--warning)]' : ''}`}>
            {summary.lowStockCount} / {summary.outOfStockCount}
          </p>
        </div>
      </div>
    </section>
  );
};
