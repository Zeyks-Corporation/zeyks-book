import React from 'react';
import {
  BellIcon, CheckIcon, ChevronLeftIcon, ChevronRightIcon, DashboardIcon, ExpenseIcon, HelpIcon,
  InvoiceIcon, LedgerIcon, LockIcon, ReportIcon, SearchIcon, SettingsIcon, UserIcon,
} from './PublicIcons';

/* A static picture of the ledger for the landing page. The figures are samples:
   each balance is the previous one plus debit less credit, and each AD date is
   the real conversion of the BS date beside it. */
const ROWS = [
  { bs: '15 Mangsir 2083', ad: '30 Nov', particulars: 'Sales Invoice - Kathmandu', reference: 'INV-1024', debit: 125000, credit: 0, balance: 420000 },
  { bs: '18 Mangsir 2083', ad: '03 Dec', particulars: 'Supplier Payment - Lalitpur', reference: 'PAY-203', debit: 0, credit: 45000, balance: 375000 },
  { bs: '22 Mangsir 2083', ad: '07 Dec', particulars: 'Office Rent - Kathmandu', reference: 'EXP-088', debit: 0, credit: 35000, balance: 340000 },
  { bs: '24 Mangsir 2083', ad: '09 Dec', particulars: 'Client Advance - Pokhara', reference: 'INV-1025', debit: 85000, credit: 0, balance: 425000 },
  { bs: '28 Mangsir 2083', ad: '13 Dec', particulars: 'IT Equipment Purchase', reference: 'EXP-089', debit: 0, credit: 62000, balance: 363000 },
  { bs: '02 Poush 2083', ad: '17 Dec', particulars: 'Consulting Services - Bhaktapur', reference: 'INV-1026', debit: 150000, credit: 0, balance: 513000 },
  { bs: '05 Poush 2083', ad: '20 Dec', particulars: 'Utility Payment (NEA)', reference: 'PAY-204', debit: 0, credit: 12500, balance: 500500 },
];

const KPIS = [
  { label: 'Total Revenue', value: 'Rs. 1,240,500.00' },
  { label: 'Total Expenses', value: 'Rs. 485,200.00' },
  { label: 'Net Balance', value: 'Rs. 755,300.00' },
  { label: 'Calendar', value: '2083 BS / 2026 AD' },
];

const NAV = [
  { label: 'Dashboard', Icon: DashboardIcon },
  { label: 'Double-Entry Ledger', Icon: LedgerIcon, active: true },
  { label: 'Invoices', Icon: InvoiceIcon },
  { label: 'Expenses', Icon: ExpenseIcon },
  { label: 'Reports', Icon: ReportIcon },
  { label: 'Settings', Icon: SettingsIcon },
];

const rupees = (value: number) =>
  `Rs. ${value.toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`;

const Amount: React.FC<{ value: number }> = ({ value }) =>
  value ? <>{rupees(value)}</> : <span className="text-slate-400">—</span>;

export const LedgerPreview: React.FC = () => (
  <div className="frost overflow-hidden rounded-2xl border text-left text-slate-900 shadow-[0_32px_80px_-24px_rgba(15,23,42,0.16)]">
    {/* Browser chrome */}
    <div aria-hidden="true" className="grid h-11 grid-cols-[1fr_auto_1fr] items-center gap-3 border-b border-slate-200/80 bg-slate-50/80 px-4">
      <div className="flex items-center gap-2">
        <span className="h-2.5 w-2.5 rounded-full bg-[#FF5F57]" />
        <span className="h-2.5 w-2.5 rounded-full bg-[#FEBC2E]" />
        <span className="h-2.5 w-2.5 rounded-full bg-[#28C840]" />
        <ChevronLeftIcon size={15} className="ml-4 hidden text-slate-500 sm:block" />
        <ChevronRightIcon size={15} className="hidden text-slate-300 sm:block" />
      </div>
      <div className="flex h-7 w-44 items-center justify-center gap-1.5 rounded-full border border-slate-200/80 bg-white text-xs text-slate-600 sm:w-72 lg:w-96">
        <LockIcon size={12} />
        zeyksbook.app
      </div>
    </div>

    <div className="flex">
      {/* Sidebar */}
      <div aria-hidden="true" className="hidden w-56 shrink-0 border-r border-slate-200/80 bg-slate-50/50 lg:block">
        <div className="flex h-14 items-center gap-2 border-b border-slate-200/80 px-4">
          <img src="/zeyks-mark.png" alt="" width={345} height={430} className="h-7 w-auto mix-blend-multiply" />
          <span className="text-sm font-semibold tracking-tight">Zeyks Book</span>
        </div>
        <div className="space-y-1 p-3">
          {NAV.map(({ label, Icon, active }) => (
            <div
              key={label}
              className={`flex h-9 items-center gap-2.5 rounded-lg px-3 text-[13px] transition-colors duration-150 ${
                active ? 'bg-slate-200/60 font-semibold text-slate-900' : 'text-slate-600 hover:bg-slate-100'
              }`}
            >
              <Icon size={16} className={active ? 'text-slate-800' : 'text-slate-500'} />
              {label}
            </div>
          ))}
        </div>
      </div>

      <div className="min-w-0 flex-1">
        {/* Utility bar */}
        <div aria-hidden="true" className="flex h-14 items-center justify-between gap-4 border-b border-slate-200/80 px-4 sm:px-6">
          <div className="flex min-w-0 items-center gap-2 whitespace-nowrap text-xs text-slate-500 tabular-nums">
            <span className="hidden md:inline">Fiscal Year 2083/84 (2026/27)</span>
            <ChevronRightIcon size={12} className="hidden text-slate-400 md:block" />
            <span className="font-medium text-slate-900">Double-Entry Ledger</span>
            <ChevronRightIcon size={12} className="hidden text-slate-400 sm:block" />
            <span className="hidden sm:inline">Currency: NPR (Rs.)</span>
          </div>
          <div className="flex shrink-0 items-center gap-3 text-slate-500">
            <div className="hidden h-8 w-40 items-center gap-2 rounded-lg border border-slate-200 px-2.5 text-xs xl:flex">
              <SearchIcon size={14} />
              Search
            </div>
            <BellIcon size={17} />
            <HelpIcon size={17} />
            <span className="flex h-7 w-7 items-center justify-center rounded-full bg-slate-200 text-slate-600">
              <UserIcon size={17} />
            </span>
          </div>
        </div>

        <div className="p-4 sm:p-6">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <p className="text-lg font-semibold tracking-tight text-slate-900 sm:text-xl">Double-Entry Ledger</p>
            <span className="inline-flex items-center gap-1.5 rounded-full border border-emerald-200 bg-emerald-50 px-2.5 py-1 text-xs font-medium text-emerald-700">
              <CheckIcon size={13} />
              Ledger Balanced
            </span>
          </div>

          <dl className="mt-4 grid grid-cols-2 gap-px overflow-hidden rounded-xl border border-slate-200 bg-slate-200 md:grid-cols-4">
            {KPIS.map(({ label, value }) => (
              <div key={label} className="bg-white px-3 py-3 sm:px-4">
                <dt className="text-xs text-slate-500">{label}</dt>
                <dd className="mt-1 whitespace-nowrap text-[11px] font-semibold tabular-nums text-slate-900 min-[360px]:text-[13px] sm:text-[15px]">{value}</dd>
              </div>
            ))}
          </dl>

          <div
            role="region" aria-label="Sample ledger entries" tabIndex={0}
            className="mt-4 overflow-x-auto overscroll-x-contain rounded-xl border border-slate-200"
          >
            <table className="w-full min-w-[800px] whitespace-nowrap text-[12.5px]">
              <caption className="sr-only">Sample double-entry ledger with illustrative figures</caption>
              <thead className="bg-slate-50 text-slate-700">
                <tr>
                  {['Date (BS / AD)', 'Particulars', 'Reference'].map((heading) => (
                    <th key={heading} scope="col" className="px-4 py-2.5 text-left font-semibold">{heading}</th>
                  ))}
                  {['Debit (NPR)', 'Credit (NPR)', 'Balance (NPR)'].map((heading) => (
                    <th key={heading} scope="col" className="px-4 py-2.5 text-right font-semibold">{heading}</th>
                  ))}
                </tr>
              </thead>
              <tbody className="tabular-nums">
                {ROWS.map((row) => (
                  <tr key={row.reference} className="border-t border-slate-100 transition-colors duration-150 hover:bg-brand-soft">
                    <td className="px-4 py-3 text-slate-600">{row.bs} / {row.ad}</td>
                    <td className="px-4 py-3 text-slate-900">{row.particulars}</td>
                    <td className="px-4 py-3 text-slate-600">{row.reference}</td>
                    <td className="px-4 py-3 text-right text-slate-900"><Amount value={row.debit} /></td>
                    <td className="px-4 py-3 text-right text-slate-900"><Amount value={row.credit} /></td>
                    <td className="px-4 py-3 text-right font-medium text-slate-900"><Amount value={row.balance} /></td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      </div>
    </div>
  </div>
);
