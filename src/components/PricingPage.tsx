import React from 'react';
import { PublicLayout } from './PublicLayout';
import { PLAN_FEATURES, ROLE_LABEL, type AppRole } from '../lib/roles';
import { REVEAL, REVEALED, useInView } from '../lib/useInView';

/**
 * Two-tier pricing page.
 *
 *   Plus     — NPR 299 / month. Dashboard, sales, purchases, expenses and
 *              settings. Designed for kirana counters that just need daily
 *              books and a stock view.
 *   Premium  — NPR 499 / month. Every feature: inventory, aged receivables &
 *              payables, reports, data health and settlements.
 *
 * Both tiers route through the same payment flow once the eSewa / Khalti
 * integration is wired up. Until then, picking a plan routes a signed-in user
 * to the admin-controlled flow (a no-op until the RPC is connected); signed-
 * out users are asked to sign in first.
 *
 * The bullet lists come from PLAN_FEATURES so this page and the dashboard's
 * upgrade card cannot drift apart.
 */

const FAQS = [
  {
    q: 'How does pricing work?',
    a: 'Two plans, billed monthly. Plus (NPR 299) is sized for kirana counters — daily books, sales, purchases and expenses. Premium (NPR 499) unlocks inventory, aged receivables & payables, print-ready reports, data health and settlements. There are no per-seat charges.',
  },
  {
    q: 'Can I upgrade from Plus to Premium later?',
    a: 'Yes. Switching plans takes effect on the next page load — the role is read from your profile each time.',
  },
  {
    q: 'Where are my financial records stored?',
    a: 'Records live in Google Cloud Firestore, a managed cloud database; sign-in is with Google through Firebase Authentication, and each account only ever sees the books it owns. You can download a JSON snapshot from Settings.',
  },
  {
    q: 'Is there a free trial or refund policy?',
    a: 'Trial terms and a refund policy are not currently published. Please contact us to confirm the current subscription terms before paying.',
  },
  {
    q: 'Is Zeyks Book approved by Nepal’s IRD?',
    a: 'The site does not publish an IRD approval or verification status. VAT reports and A4 statements are product features, not proof of government approval. Confirm your compliance requirements with the IRD or your accountant.',
  },
];

const HIDDEN = 'translate-y-3.5 opacity-0';
const EASE = 'ease-[cubic-bezier(0.22,1,0.36,1)] motion-reduce:transition-none';

export const PricingPage: React.FC<{
  currentPath: string;
  navigate: (to: string) => void;
  onSignIn: () => void;
  /** Optional: when present, the buttons route through a real plan-pick flow. */
  onPickPlan?: (plan: AppRole) => void;
  signedIn?: boolean;
}> = ({ currentPath, navigate, onSignIn, onPickPlan, signedIn = false }) => {
  const handlePick = (plan: AppRole) => {
    if (!onPickPlan) return;
    // Only plus/premium unlock books; the picker still receives 'user' and
    // 'admin' for type-completeness, but those are no-ops in the UI.
    if (plan === 'plus' || plan === 'premium') onPickPlan(plan);
  };
  const plans = useInView<HTMLDivElement>(0.05);
  const faqs = useInView<HTMLDivElement>(0.1);

  return (
    <PublicLayout currentPath={currentPath} navigate={navigate} onSignIn={onSignIn}>
      <section className="bg-transparent">
        <div className="mx-auto max-w-[1400px] px-5 pb-12 pt-16 text-center sm:px-8 lg:px-12 lg:pt-24">
          <p className="text-[11px] font-semibold uppercase tracking-[0.14em] text-[#178664]">Simple & Transparent</p>
          <h1 className="mt-3 text-4xl font-bold tracking-[-0.03em] text-slate-950 sm:text-5xl">
            Honest pricing for your business
          </h1>
          <p className="mx-auto mt-4 max-w-xl text-balance text-base leading-relaxed text-slate-600 sm:text-[17px]">
            Pick the plan that fits the size of your shop. No per-seat charges, no hidden tiers.
          </p>
        </div>

        <div className="px-5 pb-16 sm:px-8 lg:pb-20">
          <div ref={plans.ref} className="mx-auto grid max-w-4xl grid-cols-1 items-stretch gap-6 md:grid-cols-2 lg:gap-8">
            {/* Each wrapper reveals, so hover on the card inside never waits for the stagger. */}
            <div className={`${REVEAL} flex min-w-0 duration-500 ${plans.inView ? REVEALED : HIDDEN}`}>
              <PlanCard
                name={ROLE_LABEL.plus}
                note="For kirana counters"
                priceNPR={299}
                highlight={false}
                features={PLAN_FEATURES.plus}
                ctaLabel={signedIn ? 'Choose Plus' : 'Sign in to start'}
                onCta={() => {
                  if (signedIn && onPickPlan) handlePick('plus');
                  else onSignIn();
                }}
              />
            </div>
            <div style={{ transitionDelay: '80ms' }} className={`${REVEAL} flex min-w-0 duration-500 ${plans.inView ? REVEALED : HIDDEN}`}>
              <PlanCard
                name={ROLE_LABEL.premium}
                note="Every feature included"
                priceNPR={499}
                highlight
                features={PLAN_FEATURES.premium}
                ctaLabel={signedIn ? 'Choose Premium' : 'Sign in to start'}
                onCta={() => {
                  if (signedIn && onPickPlan) handlePick('premium');
                  else onSignIn();
                }}
              />
            </div>
          </div>
        </div>
      </section>

      <section className="mx-auto max-w-5xl bg-transparent px-5 sm:px-8">
        <div className="border-t border-slate-200/80 py-20 lg:py-24">
          <h2 className="mb-12 text-center text-2xl font-bold tracking-[-0.025em] text-slate-950 sm:text-3xl">
            Frequently asked questions
          </h2>
          <div ref={faqs.ref} className="grid grid-cols-1 gap-5 sm:grid-cols-2 lg:grid-cols-3">
            {FAQS.map(({ q, a }, index) => (
              <div
                key={q}
                style={{ transitionDelay: `${index * 50}ms` }}
                className={`${REVEAL} flex min-w-0 duration-500 ${faqs.inView ? REVEALED : HIDDEN}`}
              >
                <div className="w-full rounded-2xl border border-slate-200/80 bg-white/85 p-6 backdrop-blur-md transition-colors duration-200 hover:border-slate-300">
                  <h3 className="text-[15px] font-semibold leading-snug text-slate-950">{q}</h3>
                  <p className="mt-3 text-sm leading-relaxed text-slate-600">{a}</p>
                </div>
              </div>
            ))}
          </div>
        </div>
      </section>
    </PublicLayout>
  );
};

const PlanCard: React.FC<{
  name: string;
  note: string;
  priceNPR: number;
  highlight: boolean;
  features: ReadonlyArray<string>;
  ctaLabel: string;
  onCta: () => void;
}> = ({ name, note, priceNPR, highlight, features, ctaLabel, onCta }) => (
  <div
    className={`flex w-full min-w-0 flex-col rounded-2xl border bg-white/90 p-8 backdrop-blur-md transition-all duration-300 hover:-translate-y-1 motion-reduce:hover:translate-y-0 lg:p-10 ${EASE} ${
      highlight
        ? 'border-t-2 border-[#178664]/45 border-t-[#178664] shadow-[0_20px_50px_-30px_rgba(23,134,100,0.16)] hover:border-[#178664]/70 hover:border-t-[#178664]'
        : 'border-slate-200/90 hover:border-slate-300 hover:shadow-[0_20px_50px_-28px_rgba(15,23,42,0.12)]'
    }`}
  >
    <div className="flex items-baseline justify-between gap-4 border-b border-slate-100 pb-6">
      <div>
        <h2 className="text-xl font-bold tracking-tight text-slate-950">{name}</h2>
        <p className="mt-1 text-sm text-slate-500">{note}</p>
      </div>
      <p className="whitespace-nowrap text-2xl font-bold tracking-tight text-slate-950 sm:text-3xl">
        NPR {priceNPR}
        <span className="text-sm font-normal tracking-normal text-slate-500"> /Mo</span>
      </p>
    </div>
    <ul className="mt-6 flex-1 space-y-3.5">
      {features.map((item) => (
        <li key={item} className="flex items-start gap-3 text-sm leading-relaxed text-slate-600">
          <span aria-hidden="true" className={`mt-2.5 h-px w-2.5 shrink-0 ${highlight ? 'bg-[#178664]/60' : 'bg-slate-300'}`} />
          <span>{item}</span>
        </li>
      ))}
    </ul>
    <button
      type="button"
      onClick={onCta}
      className={`mt-8 w-full rounded-full py-3 text-sm font-semibold transition-all duration-200 active:scale-[0.98] motion-reduce:active:scale-100 ${EASE} ${
        highlight
          ? 'border border-transparent bg-[#178664] text-white hover:bg-[#126B50] hover:shadow-[0_8px_20px_-8px_rgba(23,134,100,0.45)]'
          : 'border border-slate-300 bg-white text-slate-900 hover:border-slate-950 hover:bg-slate-50'
      }`}
    >
      {ctaLabel}
    </button>
  </div>
);
