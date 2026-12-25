import React, { useEffect, useState } from 'react';
import { UserProfile } from '../types';
import { signInWithGoogle } from '../services/authService';
import { BS_MONTHS_NP, adToBs, fiscalYearOf, formatAd, formatBs, todayNpt } from '../lib/nepaliDate';
import { CardRibbon } from './CardRibbon';
import { HIMALAYA } from './himalaya';
import { ArrowRightIcon } from './PublicIcons';
import { Button, Callout } from './ui';

const TEXT_LINK = 'font-semibold text-brand underline-offset-4 transition-colors duration-200 hover:text-brand-hover hover:underline';

const GoogleMark: React.FC = () => (
  <span aria-hidden="true" className="flex h-7 w-7 shrink-0 items-center justify-center rounded-full bg-white">
    <svg viewBox="0 0 48 48" width="16" height="16" focusable="false">
      <path fill="#EA4335" d="M24 9.5c3.54 0 6.71 1.22 9.21 3.6l6.85-6.85C35.9 2.38 30.47 0 24 0 14.62 0 6.51 5.38 2.56 13.22l7.98 6.19C12.43 13.72 17.74 9.5 24 9.5z" />
      <path fill="#4285F4" d="M46.98 24.55c0-1.57-.15-3.09-.38-4.55H24v9.02h12.94c-.58 2.96-2.26 5.48-4.78 7.18l7.73 6c4.51-4.18 7.09-10.36 7.09-17.65z" />
      <path fill="#FBBC05" d="M10.53 28.59c-.48-1.45-.76-2.99-.76-4.59s.27-3.14.76-4.59l-7.98-6.19C.92 16.46 0 20.12 0 24c0 3.88.92 7.54 2.56 10.78l7.97-6.19z" />
      <path fill="#34A853" d="M24 48c6.48 0 11.93-2.13 15.89-5.81l-7.73-6c-2.15 1.45-4.92 2.3-8.16 2.3-6.26 0-11.57-4.22-13.47-9.91l-7.98 6.19C6.51 42.62 14.62 48 24 48z" />
    </svg>
  </span>
);

const nepaliDigits = (value: number) => String(value).replace(/\d/g, (digit) => '०१२३४५६७८९'[Number(digit)]!);

/** Today in Nepal, or null past the last year of the built-in calendar. */
const readToday = () => {
  try {
    const iso = todayNpt();
    const bs = adToBs(iso);
    return {
      nepali: `${nepaliDigits(bs.day)} ${BS_MONTHS_NP[bs.month - 1]} ${nepaliDigits(bs.year)}`,
      bs: formatBs(bs, 'long'),
      ad: formatAd(iso, 'long'),
      fiscalYear: fiscalYearOf(iso).label,
    };
  } catch {
    return null;
  }
};

const NepalPanel: React.FC = () => {
  const [today] = useState(readToday);
  return (
    <aside aria-label="Today in Nepal" className="hero-rise frost relative isolate hidden min-h-[600px] overflow-hidden rounded-3xl border [animation-delay:200ms] lg:block">
      <CardRibbon id="signin-ribbon" className="-z-10 h-[78%]" linesClassName="" />
      {today && (
        <div className="p-10 xl:p-14">
          <p className="text-sm font-semibold text-slate-600">Today in Nepal</p>
          <p lang="ne" className="mt-4 text-5xl font-bold leading-[1.3] text-slate-950 xl:text-[64px]">{today.nepali}</p>
          <p className="mt-3 text-lg text-slate-700">{today.bs} BS</p>
          <p className="mt-0.5 text-lg text-slate-700">{today.ad} AD</p>
          <p className="mt-1.5 text-sm text-slate-600">Fiscal year {today.fiscalYear}</p>
        </div>
      )}
      <div aria-hidden="true" className="pointer-events-none absolute inset-x-0 bottom-0 flex select-none justify-center overflow-hidden">
        <pre className="w-max shrink-0 whitespace-pre bg-[linear-gradient(100deg,#178664_10%,#64748B_45%,#F59E0B_72%,#D95D14_92%)] bg-[length:800px_100%] bg-clip-text bg-center bg-no-repeat text-left font-mono text-[11px] leading-[1.08] tracking-[0.08em] text-transparent opacity-80">
          {HIMALAYA}
        </pre>
      </div>
    </aside>
  );
};

/** The full-screen sign-in page. It has nothing behind it, so there is no way to dismiss it. */
export const AuthModal: React.FC<{
  isOpen: boolean;
  onSignedIn: (user: UserProfile) => void;
  arrivalNotice?: string | null;
  arrivalNoticeTone?: 'info' | 'warn';
  navigate: (to: string) => void;
}> = ({ isOpen, arrivalNotice, arrivalNoticeTone, navigate }) => {
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    if (isOpen) setError(null);
  }, [isOpen]);

  const continueWithGoogle = async () => {
    if (busy) return;
    setBusy(true);
    setError(null);
    try {
      const { signedIn, error: message } = await signInWithGoogle();
      // Signed in: stay busy until the app replaces this page with their books.
      if (signedIn) return;
      setError(message);
    } catch {
      setError('Google sign-in could not start. Please try again.');
    }
    setBusy(false);
  };

  const linkTo = (path: string) => ({
    href: path,
    onClick: (event: React.MouseEvent<HTMLAnchorElement>) => {
      if (event.button !== 0 || event.metaKey || event.ctrlKey || event.shiftKey || event.altKey) return;
      event.preventDefault();
      navigate(path);
    },
  });

  if (!isOpen) return null;

  return (
    <div className="flex min-h-svh flex-col overflow-x-clip text-slate-950">
      <header className="mx-auto flex w-full max-w-[1400px] items-center justify-between px-5 pt-5 sm:px-8 sm:pt-7 lg:px-12">
        <a {...linkTo('/')} aria-label="Zeyks Book home" className="inline-flex min-h-[44px] items-center gap-2.5 rounded-lg transition-opacity duration-200 hover:opacity-80">
          <img src="/zeyks-mark.webp" alt="" width={345} height={430} className="h-8 w-auto shrink-0 mix-blend-multiply" />
          <span className="text-[15px] font-bold tracking-[0.14em]">ZEYKS</span>
        </a>
        <a {...linkTo('/')} className="inline-flex min-h-[44px] items-center text-sm font-medium text-slate-600 transition-colors duration-200 hover:text-slate-950">
          Back to home
        </a>
      </header>

      <main className="mx-auto grid w-full max-w-[1400px] flex-1 grid-cols-1 items-center gap-14 lg:items-stretch px-5 py-10 sm:px-8 lg:grid-cols-[minmax(0,30rem)_minmax(0,1fr)] lg:px-12 xl:gap-20">
        <div className="mx-auto w-full max-w-[30rem] self-center lg:mx-0">
          <h1 className="hero-rise text-[40px] font-bold leading-[1.08] tracking-[-0.04em] sm:text-5xl xl:text-[56px]">
            Sign in to <span className="whitespace-nowrap text-brand">your books.</span>
          </h1>
          <p className="hero-rise mt-5 text-pretty text-base leading-relaxed text-slate-600 [animation-delay:60ms] sm:text-lg">
            Use your Google account. There is no separate password to create or remember.
          </p>

          <div className="hero-rise mt-8 space-y-4 [animation-delay:120ms]">
            {error && <Callout tone="error">{error}</Callout>}
            {arrivalNotice && <Callout tone={arrivalNoticeTone === 'warn' ? 'warn' : 'info'}>{arrivalNotice}</Callout>}
            <Button type="button" variant="primary" size="lg" disabled={busy}
              className="w-full gap-3 font-semibold shadow-[0_10px_24px_-4px_var(--brand-glow)]" onClick={() => void continueWithGoogle()}>
              <GoogleMark />
              {busy ? 'Opening Google…' : 'Continue with Google'}
            </Button>
          </div>

          <section aria-labelledby="new-here" className="hero-rise frost mt-8 rounded-2xl border p-6 [animation-delay:180ms] sm:p-7">
            <h2 id="new-here" className="text-[15px] font-bold tracking-tight">New to Zeyks Book?</h2>
            <ol className="mt-4 divide-y divide-slate-200/80 text-sm leading-relaxed text-slate-600">
              <li className="flex gap-4 pb-3.5">
                <span aria-hidden="true" className="w-6 shrink-0 text-slate-400">01.</span>
                <span>Continue with your Google account.</span>
              </li>
              <li className="flex gap-4 py-3.5">
                <span aria-hidden="true" className="w-6 shrink-0 text-slate-400">02.</span>
                <span>New accounts can look around, but not add records. <a {...linkTo('/contact')} className={TEXT_LINK}>Contact us</a> to activate Plus or Premium.</span>
              </li>
              <li className="flex gap-4 pt-3.5">
                <span aria-hidden="true" className="w-6 shrink-0 text-slate-400">03.</span>
                <span>Name your business, then record your first sale.</span>
              </li>
            </ol>
          </section>

          <p className="hero-rise mt-6 text-sm text-slate-600 [animation-delay:240ms]">
            Want to look first?{' '}
            <a {...linkTo('/demo')} className={`${TEXT_LINK} inline-flex items-center gap-1.5`}>
              See live demo <ArrowRightIcon size={15} />
            </a>
          </p>
        </div>

        <NepalPanel />
      </main>

      <footer className="mx-auto flex w-full max-w-[1400px] flex-wrap items-center justify-between gap-x-6 gap-y-2 px-5 pb-6 text-xs text-slate-500 sm:px-8 lg:px-12">
        <p>© {new Date().getFullYear()} Zeyks Book · Janakpur and Biratnagar, Nepal</p>
        <nav aria-label="Legal" className="flex gap-5">
          <a {...linkTo('/privacy')} className="transition-colors duration-200 hover:text-brand">Privacy Policy</a>
          <a {...linkTo('/terms')} className="transition-colors duration-200 hover:text-brand">Terms of Service</a>
        </nav>
      </footer>
    </div>
  );
};
