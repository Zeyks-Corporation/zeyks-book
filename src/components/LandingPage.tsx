import React, { Suspense } from 'react';
import { ArchitectureSection } from './ArchitectureSection';
import { DashboardPreview } from './DashboardPreview';
import { ErrorBoundary } from './ErrorBoundary';
import {
  ArrowRightIcon,
  ScaleIcon,
  ShieldCheckIcon,
  StatementIcon,
} from './PublicIcons';
import { PublicLayout } from './PublicLayout';
import { SuitedForSection } from './SuitedForSection';
import { Button } from './ui';
import { lazyPart } from '../lib/lazyPart';

const ComparisonSection = lazyPart(() => import('./ComparisonSection').then((m) => m.ComparisonSection));

export const LandingPage: React.FC<{
  currentPath?: string;
  navigate?: (to: string) => void;
  onSignIn: () => void;
}> = ({ currentPath = '/', navigate = () => {}, onSignIn }) => {
  return (
    <PublicLayout currentPath={currentPath} navigate={navigate} onSignIn={onSignIn}>
      <div className="min-h-screen">
      {/* ── Hero ── */}
      <section className="relative isolate overflow-x-clip pt-16 pb-12 text-slate-950">
        <div className="mx-auto max-w-[1400px] px-5 sm:px-8 lg:px-12">
          <div className="text-center">
            <h1 className="hero-rise mx-auto max-w-3xl text-balance text-4xl font-bold leading-[1.08] tracking-[-0.04em] text-slate-950 sm:text-5xl lg:text-[62px]">
              Accounting software for businesses <span className="whitespace-nowrap text-brand">in Nepal.</span>
            </h1>

            <p className="hero-rise mx-auto mt-5 max-w-2xl text-pretty text-base leading-relaxed text-slate-600 [animation-delay:60ms] sm:text-lg">
              Keep sales, purchases and expenses in one double-entry ledger, with NPR amounts and Bikram Sambat and Gregorian dates.
            </p>

            <div className="hero-rise mt-7 flex flex-wrap items-center justify-center gap-3 [animation-delay:120ms]">
              <button
                type="button"
                onClick={onSignIn}
                className="ease-smooth group inline-flex h-12 items-center gap-2 rounded-full bg-brand px-6 text-[15px] font-semibold text-white shadow-[0_10px_24px_-4px_var(--brand-glow)] transition-[translate,scale,background-color,box-shadow] duration-300 hover:-translate-y-0.5 hover:bg-brand-hover hover:shadow-[0_16px_32px_-4px_var(--brand-glow)] active:scale-[0.98]"
              >
                Start using Zeyks Book
                <ArrowRightIcon size={17} className="ease-smooth transition-[translate] duration-300 group-hover:translate-x-0.5" />
              </button>
              <a
                href="/demo"
                onClick={(event) => {
                  if (event.button !== 0 || event.metaKey || event.ctrlKey || event.shiftKey || event.altKey) return;
                  event.preventDefault();
                  navigate('/demo');
                }}
                className="ease-smooth group inline-flex h-12 items-center gap-2 rounded-full border border-slate-300 bg-white px-6 text-[15px] font-semibold text-slate-900 transition-[scale,background-color,border-color] duration-300 hover:border-slate-400 hover:bg-slate-50 active:scale-[0.98]"
              >
                See live demo
                <ArrowRightIcon size={17} className="ease-smooth transition-[translate] duration-300 group-hover:translate-x-0.5" />
              </a>
            </div>

            <ul className="hero-rise mt-7 flex flex-wrap items-center justify-center gap-x-7 gap-y-3 text-[15px] font-medium text-slate-700 [animation-delay:180ms]">
              <li className="flex items-center gap-2"><ShieldCheckIcon size={20} />Private business records</li>
              <li className="flex items-center gap-2"><ScaleIcon size={20} />Balanced double-entry</li>
              <li className="flex items-center gap-2"><StatementIcon size={20} />Standard A4 Statement</li>
            </ul>
          </div>

          <div className="hero-rise relative mx-auto mt-12 max-w-[1180px] [animation-delay:240ms]">
            <div aria-hidden="true" className="preview-glow pointer-events-none absolute -inset-x-64 -inset-y-32 -z-10" />
            <DashboardPreview />
          </div>
        </div>
      </section>

      <ArchitectureSection />

      {/* Below the fold, and it brings the animation library with it, so it loads on its own. */}
      <ErrorBoundary fallback={null}>
        <Suspense fallback={<div className="min-h-[860px]" />}>
          <ComparisonSection />
        </Suspense>
      </ErrorBoundary>

      <SuitedForSection />

      {/* ── Final Grand Call-to-Action (Keynote Card) ── */}
      <section className="py-18 sm:py-28">
        <div className="mx-auto max-w-5xl px-4 sm:px-6">
          <div className="relative overflow-hidden frost rounded-2xl border px-6 py-14 text-center shadow-xl sm:px-14 sm:py-20">
            <h2 className="text-[30px] font-extrabold leading-[36px] tracking-[-0.02em] text-slate-950 sm:text-[42px] sm:leading-[50px]">
              Ready for honest accounting in Nepal?
            </h2>
            <p className="mx-auto mt-4 max-w-xl text-[17px] leading-[26px] text-slate-600">
              Sign in with Google, then set up your business. Your chart of accounts and 2083 fiscal year configure in one click.
            </p>
            <div className="mt-9 flex justify-center">
              <Button
                variant="primary"
                size="lg"
                onClick={onSignIn}
                className="group h-13 whitespace-nowrap px-6 sm:px-9 text-[17px] font-semibold rounded-full shadow-xl"
              >
                Start using Zeyks Book
                <ArrowRightIcon size={17} className="ease-smooth transition-[translate] duration-300 group-hover:translate-x-0.5" />
              </Button>
            </div>
          </div>
        </div>
      </section>
      </div>
    </PublicLayout>
  );
};
