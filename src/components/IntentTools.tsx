import React, { useId, useState } from 'react';
import { formatNpr, parseAmount, splitVat } from '../lib/money';
import {
  adToBs, BS_MAX_YEAR, BS_MIN_YEAR, BS_MONTHS, BS_MONTHS_NP, bsDaysInMonth, bsToAd, todayNpt,
} from '../lib/nepaliDate';
import { PANEL } from './PublicPage';

const FIELD = 'h-12 w-full min-w-0 rounded-xl border border-slate-300 bg-white px-2 text-base sm:px-3 text-slate-950 focus:border-brand focus:outline-none focus:ring-2 focus:ring-brand/30';
const LABEL = 'mb-1.5 block text-[13px] font-medium text-slate-600';
const CARD = `${PANEL} p-6 sm:p-8`;

const FIRST_DAY = bsToAd(BS_MIN_YEAR, 1, 1);
const LAST_DAY = bsToAd(BS_MAX_YEAR, 12, bsDaysInMonth(BS_MAX_YEAR, 12));
const YEARS = Array.from({ length: BS_MAX_YEAR - BS_MIN_YEAR + 1 }, (_, i) => BS_MAX_YEAR - i);

/** Both calendars edit the same day, so the two sides can never disagree. */
const DateConverter: React.FC = () => {
  const id = useId();
  const [day, setDay] = useState(todayNpt);
  const [typed, setTyped] = useState(day);
  const bs = adToBs(day);
  // Named here and not looked up: at the ends of the table half of the fiscal year is outside it.
  const fiscalYear = bs.month >= 4 ? bs.year : bs.year - 1;
  const choose = (next: string) => { setDay(next); setTyped(next); };
  const pickBs = (year: number, month: number, date: number) =>
    choose(bsToAd(year, month, Math.min(date, bsDaysInMonth(year, month))));
  const inRange = (value: string) => /^\d{4}-\d{2}-\d{2}$/.test(value) && value >= FIRST_DAY && value <= LAST_DAY;
  const long = new Date(`${day}T00:00:00Z`).toLocaleDateString('en-GB', {
    timeZone: 'UTC', weekday: 'long', day: 'numeric', month: 'long', year: 'numeric',
  });

  return (
    <section aria-label="Date converter" className={CARD}>
      <div className="grid gap-6 md:grid-cols-2">
        <fieldset className="min-w-0">
          <legend className="mb-3 text-[17px] font-bold text-slate-950">Nepali date (BS)</legend>
          <div className="grid grid-cols-[1.15fr_1.45fr_0.9fr] gap-2">
            <div className="min-w-0">
              <label className={LABEL} htmlFor={`${id}-y`}>Year</label>
              <select id={`${id}-y`} className={FIELD} value={bs.year} onChange={(e) => pickBs(Number(e.target.value), bs.month, bs.day)}>
                {YEARS.map((year) => <option key={year}>{year}</option>)}
              </select>
            </div>
            <div className="min-w-0">
              <label className={LABEL} htmlFor={`${id}-m`}>Month</label>
              <select id={`${id}-m`} className={FIELD} value={bs.month} onChange={(e) => pickBs(bs.year, Number(e.target.value), bs.day)}>
                {BS_MONTHS.map((name, i) => <option key={name} value={i + 1}>{name}</option>)}
              </select>
            </div>
            <div className="min-w-0">
              <label className={LABEL} htmlFor={`${id}-d`}>Day</label>
              <select id={`${id}-d`} className={FIELD} value={bs.day} onChange={(e) => pickBs(bs.year, bs.month, Number(e.target.value))}>
                {Array.from({ length: bsDaysInMonth(bs.year, bs.month) }, (_, i) => <option key={i}>{i + 1}</option>)}
              </select>
            </div>
          </div>
        </fieldset>
        <fieldset className="min-w-0">
          <legend className="mb-3 text-[17px] font-bold text-slate-950">English date (AD)</legend>
          <label className={LABEL} htmlFor={`${id}-ad`}>Date</label>
          <input id={`${id}-ad`} type="date" className={FIELD} value={typed} min={FIRST_DAY} max={LAST_DAY}
            onChange={(e) => { setTyped(e.target.value); if (inRange(e.target.value)) setDay(e.target.value); }} />
          {typed !== day && typed !== '' && (
            <p role="alert" className="mt-2 text-[13px] text-red-700">Choose a date between {FIRST_DAY} and {LAST_DAY}.</p>
          )}
        </fieldset>
      </div>
      <div aria-live="polite" className="mt-6 border-t border-slate-200 pt-6">
        <p className="text-balance text-2xl font-bold tracking-[-0.02em] text-slate-950 sm:text-3xl">
          {bs.day} {BS_MONTHS[bs.month - 1]} {bs.year} BS <span className="text-slate-400">=</span> {long}
        </p>
        <p className="mt-2 text-[15px] text-slate-600">
          <span lang="ne">{BS_MONTHS_NP[bs.month - 1]}</span> · Fiscal year {fiscalYear}/{String((fiscalYear + 1) % 100).padStart(2, '0')}
        </p>
      </div>
      <button type="button" onClick={() => choose(todayNpt())} className="mt-5 min-h-[44px] text-[15px] font-semibold text-brand hover:underline">
        Go to today
      </button>
    </section>
  );
};

const VAT_RATE = 13;

const VatCalculator: React.FC = () => {
  const id = useId();
  const [amount, setAmount] = useState('1000');
  const [inclusive, setInclusive] = useState(false);
  const { net, tax, gross } = splitVat(Math.max(0, parseAmount(amount)), VAT_RATE, inclusive);

  return (
    <section aria-label="VAT calculator" className={CARD}>
      <div className="grid gap-6 md:grid-cols-2">
        <div>
          <label className={LABEL} htmlFor={`${id}-amount`}>Amount in rupees</label>
          <input id={`${id}-amount`} inputMode="decimal" autoComplete="off" className={FIELD} value={amount} onChange={(e) => setAmount(e.target.value)} />
        </div>
        <fieldset>
          <legend className={LABEL}>This amount is</legend>
          <div className="grid grid-cols-2 gap-2">
            {[{ label: 'Before VAT', value: false }, { label: 'With VAT', value: true }].map((option) => (
              <label key={option.label} className="flex h-12 cursor-pointer items-center justify-center gap-2 rounded-xl border border-slate-300 bg-white px-2 text-[15px] text-slate-700 has-[:checked]:border-brand has-[:checked]:bg-brand-soft has-[:checked]:font-semibold has-[:checked]:text-brand has-[:focus-visible]:ring-2 has-[:focus-visible]:ring-brand/30">
                <input type="radio" name={`${id}-mode`} className="accent-[var(--brand-primary)]" checked={inclusive === option.value} onChange={() => setInclusive(option.value)} />
                {option.label}
              </label>
            ))}
          </div>
        </fieldset>
      </div>
      <dl aria-live="polite" className="mt-6 grid gap-5 border-t border-slate-200 pt-6 sm:grid-cols-3">
        {[['Before VAT', net], [`VAT at ${VAT_RATE}%`, tax], ['Total with VAT', gross]].map(([label, value]) => (
          <div key={label} className="min-w-0">
            <dt className="text-[13px] text-slate-600">{label}</dt>
            <dd className="mt-1 break-words text-2xl font-bold tabular-nums tracking-[-0.02em] text-slate-950">{formatNpr(Number(value))}</dd>
          </div>
        ))}
      </dl>
    </section>
  );
};

export const IntentTool: React.FC<{ tool: 'date' | 'vat' }> = ({ tool }) => (
  <div className="mx-auto mb-5 max-w-5xl px-5 sm:px-8">{tool === 'date' ? <DateConverter /> : <VatCalculator />}</div>
);
