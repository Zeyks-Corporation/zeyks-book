import React from 'react';
import { bsToAd, formatAd } from '../lib/nepaliDate';
import { useInView } from '../lib/useInView';
import { LockIcon, PartialIcon } from './PublicIcons';

const JOURNAL = [
  { account: 'Sundry Debtors', debit: 'NPR 45,200.00', credit: null },
  { account: 'Sales Revenue (Standard)', debit: null, credit: 'NPR 40,000.00' },
  { account: 'Output VAT (13%)', debit: null, credit: 'NPR 5,200.00' },
];

const TAG = 'inline-flex items-center gap-1.5 rounded-md border border-slate-200/80 bg-slate-100 px-2.5 py-1 text-xs font-medium tabular-nums text-slate-700';

/** Fades its child up the first time it is scrolled into view. */
const Reveal: React.FC<{ delay?: number; className?: string; children: React.ReactNode }> = ({
  delay = 0, className = '', children,
}) => {
  const { ref, inView: shown } = useInView<HTMLDivElement>();

  return (
    <div
      ref={ref}
      style={{ transitionDelay: `${delay}ms` }}
      className={`ease-smooth transition-[opacity,translate] duration-700 motion-reduce:translate-y-0 motion-reduce:opacity-100 motion-reduce:transition-none print:translate-y-0 print:opacity-100 ${
        shown ? 'translate-y-0 opacity-100' : 'translate-y-3 opacity-0'
      } ${className}`}
    >
      {children}
    </div>
  );
};

const Card: React.FC<{ index: string; title: string; description: string; children: React.ReactNode }> = ({
  index, title, description, children,
}) => (
  <article className="flex h-full flex-col rounded-2xl frost border p-7 transition-all duration-300 ease-[cubic-bezier(0.22,1,0.36,1)] hover:-translate-y-0.5 hover:border-slate-300 hover:shadow-[0_18px_40px_-24px_rgba(15,23,42,0.14)] lg:p-8">
    <span aria-hidden="true" className="font-mono text-xs text-slate-600">{index}</span>
    <h3 className="mt-2 text-xl font-semibold tracking-tight text-slate-950">{title}</h3>
    <p className="mt-2 max-w-xl text-pretty text-sm leading-relaxed text-slate-600">{description}</p>
    {children}
  </article>
);

const Amount: React.FC<{ value: string | null }> = ({ value }) => (
  <td className="whitespace-nowrap px-4 py-3 text-right">
    {value ?? <span className="text-slate-500">—</span>}
  </td>
);

export const ArchitectureSection: React.FC = () => (
  <section id="capabilities" className="text-slate-950">
    <div className="mx-auto max-w-[1400px] px-5 py-20 sm:px-8 lg:px-12 lg:py-28">
      <Reveal>
        <p className="text-xs font-semibold uppercase tracking-[0.14em] text-slate-500">Engineered for certainty</p>
        <h2 className="mt-3 text-3xl font-bold leading-[1.1] tracking-[-0.03em] text-slate-950 sm:text-4xl lg:text-[42px]">
          Balances that match your books.
        </h2>
        <p className="mt-4 max-w-xl text-base leading-relaxed text-slate-600 sm:text-[17px]">
          Accounting software should not guess. Every balance in Zeyks Book derives strictly from posted ledger rows.
        </p>
      </Reveal>

      <div className="mt-12 grid grid-cols-1 gap-6 lg:grid-cols-12">
        <Reveal className="min-w-0 lg:col-span-7 xl:col-span-8">
          <Card
            index="01"
            title="Double entry, by construction"
            description="Every invoice, bill, expense and settlement writes balanced debit and credit entries. The ledger is the single source of truth — never a detached running total that can silently drift."
          >
            <div className="mt-6 overflow-hidden rounded-xl border border-slate-200 bg-white">
              <div role="region" aria-label="Sample journal entry" tabIndex={0} className="overflow-x-auto">
                <table className="w-full min-w-[440px] text-left">
                  <thead className="border-b border-slate-200 bg-slate-50/80 text-xs text-slate-500">
                    <tr>
                      <th scope="col" className="px-4 py-2.5 font-medium">Account</th>
                      <th scope="col" className="px-4 py-2.5 text-right font-medium">Debit</th>
                      <th scope="col" className="px-4 py-2.5 text-right font-medium">Credit</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100 text-sm tabular-nums text-slate-800">
                    {JOURNAL.map(({ account, debit, credit }) => (
                      <tr key={account}>
                        <td className="whitespace-nowrap px-4 py-3">{account}</td>
                        <Amount value={debit} />
                        <Amount value={credit} />
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
              <div className="flex items-center gap-2 border-t border-emerald-100 bg-emerald-50/80 px-4 py-2.5 text-xs font-medium tabular-nums text-emerald-700">
                <span aria-hidden="true" className="h-1.5 w-1.5 rounded-full bg-emerald-500" />
                Balanced · Diff NPR 0.00
              </div>
            </div>
          </Card>
        </Reveal>

        <Reveal delay={80} className="min-w-0 lg:col-span-5 xl:col-span-4">
          <Card
            index="02"
            title="Bikram Sambat & NPR"
            description="Dates recorded in BS with Gregorian AD beside them. Fiscal year automatically opens on Shrawan 1 and closes on Ashadh 31."
          >
            <div className="mt-auto pt-6">
              <div className="overflow-hidden rounded-xl border border-slate-200 bg-white">
                <div className="grid grid-cols-2 divide-x divide-slate-200 py-5">
                  <div className="px-4 sm:px-5">
                    <p className="text-[11px] font-medium uppercase tracking-wider text-slate-500">Nepali (BS)</p>
                    <p lang="ne" className="mt-1.5 text-lg font-semibold text-slate-950 sm:text-xl">२०८३ श्रावण १</p>
                  </div>
                  <div className="px-4 sm:px-5">
                    <p className="text-[11px] font-medium uppercase tracking-wider text-slate-500">English (AD)</p>
                    <p className="mt-1.5 text-lg font-semibold tabular-nums text-slate-950 sm:text-xl">
                      {formatAd(bsToAd(2083, 4, 1), 'long')}
                    </p>
                  </div>
                </div>
                <div className="border-t border-slate-200 bg-slate-50/70 px-4 py-3.5 sm:px-5">
                  <p className="text-xs tabular-nums text-slate-500">FY 2083/84 · Shrawan 1 – Ashadh 31</p>
                  <div aria-hidden="true" className="mt-2 h-1.5 w-full overflow-hidden rounded-full bg-slate-200">
                    <div className="h-full w-[42%] rounded-full bg-slate-400" />
                  </div>
                </div>
              </div>
            </div>
          </Card>
        </Reveal>
      </div>

      <div className="mt-6 grid grid-cols-1 gap-6 md:grid-cols-3">
        <Reveal>
          <Card
            index="03"
            title="Honest settlements"
            description="Part payments, voids, and reversals. What is owed is always the document total less valid settlements."
          >
            <div className="mt-auto pt-5">
              <span className={TAG}><PartialIcon size={12} stroke={2.5} className="text-slate-500" />Partial · Rs. 15,000 due</span>
            </div>
          </Card>
        </Reveal>

        <Reveal delay={80}>
          <Card
            index="04"
            title="Reports for accountant review"
            description="Profit & Loss, Balance Sheet, VAT summaries, Trial Balance, and Cash & Bank statements ready for A4 export."
          >
            <div className="mt-auto flex flex-wrap items-center gap-1.5 pt-5">
              {['P&L', 'Balance Sheet', 'VAT'].map((label) => <span key={label} className={TAG}>{label}</span>)}
            </div>
          </Card>
        </Reveal>

        <Reveal delay={160}>
          {/* The privacy page and llms.txt say no automatic backup is promised,
              so this card names the export that does exist. */}
          <Card
            index="05"
            title="Managed cloud storage"
            description="Business records are stored in managed cloud infrastructure with account-scoped isolation and a downloadable JSON snapshot."
          >
            <div className="mt-auto pt-5">
              <span className={TAG}><LockIcon size={12} stroke={2.5} className="text-slate-500" />Account-scoped storage</span>
            </div>
          </Card>
        </Reveal>
      </div>
    </div>
  </section>
);
