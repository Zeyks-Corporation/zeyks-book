import React from 'react';
import AnimatedContent from './reactbits/AnimatedContent';

const ROWS = [
  {
    requirement: 'Nepali Calendar (BS & AD)',
    zeyks: 'Native Bikram Sambat with AD dual dates and Shrawan 1 fiscal year',
    spreadsheets: 'Manual date formulas that break on leap months',
    erp: 'Gregorian (AD) only with manual workarounds',
  },
  {
    requirement: 'Ledger Reconciliation',
    zeyks: 'Built-in double entry, so debits always equal credits',
    spreadsheets: 'Prone to silent formula overwrites and drift',
    erp: 'Rigid setup with slow syncing',
  },
  {
    requirement: 'Statement Output',
    zeyks: 'Clean A4 reports for P&L, Balance Sheet, and VAT',
    spreadsheets: 'Broken print scaling and awkward page breaks',
    erp: 'US-Letter exports that need reformatting',
  },
  {
    requirement: 'Data Ownership',
    zeyks: 'Managed cloud database, with records private to your business',
    spreadsheets: 'Files and access depend on manual sharing',
    erp: 'Storage terms vary by provider and plan',
  },
];

/* A long, soft landing: quick to appear, slow to settle. */
const GLIDE = 'expo.out';

const HEAD = 'px-6 py-5 font-semibold lg:px-8';
const CELL = 'px-6 py-7 align-top transition-colors duration-200 ease-out lg:px-8';
const QUIET = `${CELL} font-normal text-slate-600 group-hover:bg-slate-50/90`;

export const ComparisonSection: React.FC = () => (
  <section className="text-slate-950">
    <div className="mx-auto max-w-[1400px] px-5 py-20 sm:px-8 lg:px-12 lg:py-28">
      <AnimatedContent distance={36} duration={1.1} ease={GLIDE} blur={6} stagger={0.1}>
        <h2 className="text-3xl font-bold leading-[1.1] tracking-[-0.03em] text-slate-950 sm:text-4xl lg:text-[42px]">
          Why Nepali businesses choose Zeyks Book
        </h2>
        <p className="mt-3 text-base text-slate-700 sm:text-[17px]">
          Compare native double-entry accounting against spreadsheets and generic ERPs.
        </p>
      </AnimatedContent>

      <AnimatedContent className="mt-12" distance={56} duration={1.3} ease={GLIDE} scale={0.985} threshold={0.15}>
        <div
          role="region" aria-label="Zeyks Book compared with spreadsheets and foreign ERPs" tabIndex={0}
          className="overflow-x-auto overscroll-x-contain frost rounded-xl border [-webkit-overflow-scrolling:touch]"
        >
          <table className="w-full min-w-[760px] border-collapse text-left">
            <thead className="border-b border-slate-200 bg-slate-50/70 text-sm">
              <tr>
                <th scope="col" className={`${HEAD} w-[24%] text-slate-700`}>Requirement</th>
                <th scope="col" className={`${HEAD} relative w-[28%] bg-brand-soft text-brand-hover`}>
                  <AnimatedContent
                    as="span" aria-hidden="true" className="absolute inset-x-0 top-0 h-0.5 bg-brand"
                    wipe="right" distance={0} initialOpacity={1} duration={1.1} ease="power3.inOut" delay={0.25} threshold={0.15}
                  />
                  Zeyks Book
                </th>
                <th scope="col" className={`${HEAD} w-[24%] text-slate-600`}>Spreadsheets</th>
                <th scope="col" className={`${HEAD} w-[24%] text-slate-600`}>Foreign / Legacy ERP</th>
              </tr>
            </thead>
            <AnimatedContent
              as="tbody" className="divide-y divide-slate-200 text-[15px] leading-relaxed"
              distance={26} duration={1} ease={GLIDE} stagger={0.09} delay={0.15} threshold={0.15}
            >
              {ROWS.map((row) => (
                <tr key={row.requirement} className="group">
                  <th scope="row" className={`${CELL} font-semibold text-slate-950 group-hover:bg-slate-50/90`}>{row.requirement}</th>
                  <td className={`${CELL} bg-brand-soft/75 font-medium text-slate-900 group-hover:bg-brand-soft-hover/90`}>{row.zeyks}</td>
                  <td className={QUIET}>{row.spreadsheets}</td>
                  <td className={QUIET}>{row.erp}</td>
                </tr>
              ))}
            </AnimatedContent>
          </table>
        </div>
      </AnimatedContent>
    </div>
  </section>
);
