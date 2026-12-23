import React, { useState } from 'react';
import { CardRibbon } from './CardRibbon';
import { REVEAL, REVEALED, useInView } from '../lib/useInView';

const CARDS = [
  {
    title: 'Shops & Suppliers',
    text: 'Retail shops, wholesale suppliers, consultancies, and service businesses operating in Nepal that want daily sales, purchases, and expenses tracked in one place without messy spreadsheets.',
  },
  {
    title: 'Strict Ledger Agreement',
    text: 'Businesses that need customer receivables and supplier payables to strictly match the general ledger at all times—so balances stay accurate, auditable, and free from silent discrepancies.',
  },
  {
    title: 'A4 Accountant Reports',
    text: 'Teams preparing clean, print-ready A4 statements, ledgers, and VAT working reports to hand directly to their accountant or auditor for smooth quarterly and year-end review.',
  },
  {
    title: 'Dual-Date Fiscal Years',
    text: 'Nepali businesses maintaining NPR books across both Bikram Sambat and Gregorian calendars, with Shrawan–Ashadh fiscal years configured cleanly from day one.',
  },
];

const SOFT = 'ease-[cubic-bezier(0.22,1,0.36,1)] motion-reduce:transition-none';

export const SuitedForSection: React.FC = () => {
  const { ref, inView } = useInView<HTMLDivElement>(0.15);
  const [activeIndex, setActiveIndex] = useState<number | null>(null);
  const reset = () => setActiveIndex(null);

  return (
    <section className="bg-transparent py-20 lg:py-28">
      <div ref={ref} className="mx-auto max-w-[1400px] px-5 sm:px-8 lg:px-12">
        <h2 className={`${REVEAL} text-3xl font-bold leading-[1.1] tracking-[-0.03em] text-slate-950 duration-500 sm:text-4xl lg:text-[44px] ${
          inView ? REVEALED : 'translate-y-3 opacity-0'
        }`}
        >
          Suited for
        </h2>

        <div className="mt-12 grid auto-rows-fr grid-cols-1 gap-5 sm:grid-cols-2 lg:grid-cols-4 lg:gap-6">
          {CARDS.map(({ title, text }, index) => {
            const active = index === activeIndex;
            const activate = () => setActiveIndex(index);
            return (
              /* Three layers: this one takes the pointer and never moves, so the card cannot
                 slip out from under the cursor; the next reveals; the last pops up.
                 will-change is dropped while popped up, or the enlarged text stays blurry. */
              <div
                key={title}
                role="group"
                aria-labelledby={`suited-${index}`}
                tabIndex={0}
                onMouseEnter={activate}
                onMouseLeave={reset}
                onFocus={activate}
                onBlur={reset}
                onClick={activate}
                className={`group relative flex min-w-0 outline-none ${active ? 'z-20' : ''}`}
              >
                <div
                  style={{ transitionDelay: `${index * 70}ms` }}
                  className={`${REVEAL} flex w-full min-w-0 duration-550 ${inView ? REVEALED : 'translate-y-5 opacity-0'}`}
                >
                  <article className={`relative flex w-full min-w-0 flex-col overflow-hidden rounded-2xl border p-7 backdrop-blur-md transition-[transform,box-shadow,border-color,background-color] duration-300 group-focus-visible:ring-2 group-focus-visible:ring-brand xl:p-8 ${SOFT} ${
                    active
                      ? 'transform-[translateY(-10px)_scale(1.045)] border-slate-300 bg-white/95 shadow-[0_28px_60px_-20px_rgba(15,23,42,0.16)]'
                      : 'transform-[translateY(0)_scale(1)] will-change-transform border-slate-200/80 bg-white/85'
                  }`}
                  >
                    <CardRibbon
                      id={`suited-ribbon-${index}`}
                      className={`h-44 transition-[opacity,transform] duration-300 ${SOFT} ${
                        active ? 'transform-[scale(1)] opacity-100' : 'transform-[scale(0.95)] opacity-0'
                      }`}
                      linesClassName={active ? '' : '[animation-play-state:paused]'}
                    />
                    <span
                      aria-hidden="true"
                      className={`origin-left select-none text-5xl font-normal leading-none tracking-tight text-slate-200 transition-[opacity,transform] duration-200 ease-out motion-reduce:transition-none lg:text-[56px] ${
                        active ? 'transform-[scale(0.95)] opacity-0' : 'transform-[scale(1)] opacity-100'
                      }`}
                    >
                      {`0${index + 1}.`}
                    </span>
                    {/* The top padding keeps the words clear of the ribbon. */}
                    <div className="relative z-10 pt-18">
                      <h3 id={`suited-${index}`} className="text-lg font-bold leading-snug tracking-tight text-slate-950">{title}</h3>
                      <p className="mt-2.5 text-sm leading-relaxed text-slate-600">{text}</p>
                    </div>
                  </article>
                </div>
              </div>
            );
          })}
        </div>
      </div>
    </section>
  );
};
