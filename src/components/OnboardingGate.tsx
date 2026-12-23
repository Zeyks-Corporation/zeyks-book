import React, { useId, useRef, useState } from 'react';
import type { CreateBusinessParams } from '../services/businessService';
import Stepper, { Step } from './reactbits/Stepper';
import { Callout } from './ui';
import './reactbits/Stepper.css';

/* 16px on phones: iOS zooms the whole page into any smaller input. */
const INPUT = 'mt-1.5 w-full rounded-xl border border-slate-200 bg-white px-4 py-3 text-base text-slate-950 outline-none transition-colors duration-200 placeholder:text-slate-400 focus:border-[#178664] focus:ring-2 focus:ring-[#178664]/15 disabled:bg-slate-50 disabled:text-slate-500 sm:text-sm';

const TextField: React.FC<{
  label: string; value: string; onChange: (value: string) => void; required?: boolean; error?: string;
} & Omit<React.InputHTMLAttributes<HTMLInputElement>, 'onChange' | 'value'>> = ({ label, value, onChange, required, error, ...input }) => {
  const id = useId();
  return (
    <div>
      <label htmlFor={id} className="block text-xs font-semibold text-slate-700">
        {label}{required && <span aria-hidden="true" className="text-[var(--destructive)]"> *</span>}
      </label>
      <input
        {...input} id={id} value={value} onChange={(event) => onChange(event.target.value)} className={INPUT}
        aria-required={required || undefined} aria-invalid={error ? true : undefined}
        aria-describedby={error ? `${id}-error` : undefined}
      />
      {error && <p id={`${id}-error`} className="mt-1.5 text-xs text-[var(--destructive)]">{error}</p>}
    </div>
  );
};

const StepHead: React.FC<{ title: string; children: React.ReactNode }> = ({ title, children }) => (
  <div className="mb-5">
    <h2 className="text-xl font-bold tracking-[-0.02em] text-slate-950">{title}</h2>
    <p className="mt-1.5 text-sm leading-relaxed text-slate-600">{children}</p>
  </div>
);

const Shell: React.FC<{ onSignOut: () => void; busy?: boolean; children: React.ReactNode }> = ({ onSignOut, busy, children }) => (
  <div className="flex min-h-svh flex-col text-slate-950">
    <header className="mx-auto flex w-full max-w-[1400px] items-center justify-between px-5 pt-5 sm:px-8 sm:pt-7 lg:px-12">
      <span className="inline-flex min-h-[44px] items-center gap-2.5">
        <img src="/zeyks-mark.png" alt="" width={345} height={430} className="h-8 w-auto shrink-0 mix-blend-multiply" />
        <span className="text-[15px] font-bold tracking-[0.14em]">ZEYKS</span>
      </span>
      <button type="button" onClick={onSignOut} disabled={busy} className="inline-flex min-h-[44px] items-center text-sm font-medium text-slate-600 transition-colors duration-200 hover:text-slate-950 disabled:opacity-50">
        Sign out
      </button>
    </header>
    <main className="flex flex-1 flex-col items-center justify-center px-5 py-10 sm:px-8">{children}</main>
  </div>
);

/** First-run business setup, shown once before the app is usable. */
export const OnboardingGate: React.FC<{
  onComplete: (details: CreateBusinessParams) => Promise<void>;
  onSignOut: () => void;
  busy?: boolean;
  error?: string | null;
  readOnly?: boolean;
}> = ({ onComplete, onSignOut, busy = false, error, readOnly = false }) => {
  const [step, setStep] = useState(1);
  const [form, setForm] = useState({ businessName: '', ownerName: '', phone: '', city: '', panNumber: '', vatRegistered: false });
  const set = <K extends keyof typeof form>(key: K, value: (typeof form)[K]) => setForm((now) => ({ ...now, [key]: value }));
  const steppedAt = useRef(0);

  if (readOnly) {
    return (
      <Shell onSignOut={onSignOut}>
        <div className="hero-rise w-full max-w-md rounded-2xl border border-slate-200/80 bg-white/90 p-7 backdrop-blur-md sm:p-9">
          <h1 className="text-2xl font-bold tracking-[-0.025em]">Starter is read-only</h1>
          <p className="mt-3 text-[15px] leading-relaxed text-slate-600">
            This account can view records for businesses it belongs to. Ask an administrator to assign Plus or Premium to create a business or make changes. Existing records are preserved.
          </p>
        </div>
      </Shell>
    );
  }

  const nameMissing = !form.businessName.trim();
  // The same rule the database enforces, so a wrong PAN is caught here.
  const panWrong = form.panNumber !== '' && !/^\d{9}$/.test(form.panNumber);
  /** The first step that still needs fixing, or null. */
  const blockedAt = nameMissing ? 1 : panWrong ? 3 : null;

  const changeStep = (next: number) => {
    if (busy || (blockedAt !== null && next > blockedAt)) return;
    steppedAt.current = Date.now();
    setStep(next);
  };

  const finish = () => {
    // "Create my books" appears where "Continue" was: a double click must not press both.
    if (busy || blockedAt !== null || Date.now() - steppedAt.current < 500) return;
    void onComplete({
      businessName: form.businessName.trim(),
      ownerName: form.ownerName.trim(),
      phone: form.phone.trim(),
      city: form.city.trim(),
      panNumber: form.panNumber,
      vatRegistered: form.vatRegistered,
    });
  };

  const review: Array<[string, string]> = [
    ['Business', form.businessName.trim()],
    ['Owner', form.ownerName.trim()],
    ['Phone', form.phone.trim()],
    ['City', form.city.trim()],
    ['PAN', form.panNumber],
    ['VAT', form.vatRegistered ? 'Registered, 13%' : 'Not registered'],
    ['Fiscal year', 'Starts Shrawan 1'],
  ];

  return (
    <Shell onSignOut={onSignOut} busy={busy}>
      <div className="mb-8 max-w-xl text-center">
        <h1 className="hero-rise text-4xl font-bold leading-[1.08] tracking-[-0.04em] sm:text-5xl">
          Set up <span className="whitespace-nowrap text-brand">your books.</span>
        </h1>
        <p className="hero-rise mt-4 text-base leading-relaxed text-slate-600 [animation-delay:60ms]">
          This only takes a moment. You can change any of it later in Settings.
        </p>
      </div>

      {/* Enter in a field presses the stepper's own submit button. */}
      <form noValidate onSubmit={(event) => event.preventDefault()} className="hero-rise flex w-full max-w-[560px] flex-col gap-4 [animation-delay:120ms]">
        {error && <Callout tone="error">{error}</Callout>}
        <Stepper
          step={step}
          onStepChange={changeStep}
          onFinalStepCompleted={finish}
          linear
          disableStepIndicators={busy}
          theme="light"
          accentColor="#178664"
          width={560}
          className="stepper--zeyks"
          style={{ '--stepper-frame': 'rgba(255, 255, 255, 0.9)', '--stepper-frame-shadow': '0 24px 60px -28px rgba(15, 23, 42, 0.22)' } as React.CSSProperties}
          completeButtonText={busy ? 'Setting up…' : 'Create my books'}
          backButtonProps={{ disabled: busy }}
          nextButtonProps={{ type: 'submit', disabled: busy || (blockedAt !== null && step >= blockedAt) }}
        >
          <Step title="Business">
            <StepHead title="What is your business called?">This name prints on your invoices and reports.</StepHead>
            <div className="space-y-4">
              <TextField label="Business name" required autoFocus autoComplete="organization" disabled={busy} placeholder="e.g. Himal Traders" value={form.businessName} onChange={(v) => set('businessName', v)} />
              <TextField label="Owner’s name" autoComplete="name" disabled={busy} placeholder="Ram Shrestha" value={form.ownerName} onChange={(v) => set('ownerName', v)} />
            </div>
          </Step>
          <Step title="Contact">
            <StepHead title="How do customers reach you?">Both are optional. Leave them empty to add later.</StepHead>
            <div className="space-y-4">
              <TextField label="Phone" type="tel" autoFocus autoComplete="tel" disabled={busy} placeholder="98XXXXXXXX" value={form.phone} onChange={(v) => set('phone', v)} />
              <TextField label="City" autoComplete="address-level2" disabled={busy} placeholder="Janakpur" value={form.city} onChange={(v) => set('city', v)} />
            </div>
          </Step>
          <Step title="Tax">
            <StepHead title="Tax details">Optional. Tick VAT only if the business is registered for it.</StepHead>
            <div className="space-y-4">
              <TextField
                label="PAN number" autoFocus inputMode="numeric" maxLength={9} disabled={busy} placeholder="Nine digits"
                value={form.panNumber} onChange={(v) => set('panNumber', v.replace(/\D/g, ''))}
                error={panWrong ? 'A Nepali PAN is nine digits.' : undefined}
              />
              <label className="flex cursor-pointer items-start gap-3 rounded-xl border border-slate-200 bg-white p-4">
                <input type="checkbox" checked={form.vatRegistered} disabled={busy} onChange={(event) => set('vatRegistered', event.target.checked)} className="mt-0.5 h-4 w-4 accent-[#178664]" />
                <span className="text-sm">
                  <span className="font-semibold text-slate-950">VAT registered</span>
                  <span className="mt-0.5 block text-slate-600">New invoices start with 13% VAT.</span>
                </span>
              </label>
            </div>
          </Step>
          <Step title="Review">
            <StepHead title="Check and create">Your chart of accounts is added for you.</StepHead>
            <dl className="divide-y divide-slate-200/80 rounded-xl border border-slate-200 bg-white px-4 text-sm">
              {review.map(([label, value]) => (
                <div key={label} className="flex justify-between gap-6 py-2.5">
                  <dt className="shrink-0 text-slate-500">{label}</dt>
                  <dd className="min-w-0 break-words text-right font-medium text-slate-950">{value || 'Not added'}</dd>
                </div>
              ))}
            </dl>
          </Step>
        </Stepper>
      </form>
    </Shell>
  );
};
