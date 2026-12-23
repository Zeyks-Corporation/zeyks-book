import React from 'react';
import { CardRibbon } from './CardRibbon';
import { PublicLayout } from './PublicLayout';
import { Reveal } from './Reveal';

const PRINCIPLES = [
  {
    title: 'Double-entry integrity',
    body: 'Every single ledger entry must balance. We build accounting software where balances are derived, never hardcoded or patched over.',
  },
  {
    title: 'Data sovereignty',
    body: 'Your books are stored in a managed cloud database. You can download a JSON backup from Settings; restore is not available yet.',
  },
  {
    title: 'Built for Nepal',
    body: 'Designed around the Bikram Sambat calendar, a fiscal year starting Shrawan 1, NPR formatting, and reports that support accounting workflows. IRD approval is not claimed.',
  },
];

const EASE = 'ease-[cubic-bezier(0.22,1,0.36,1)] motion-reduce:transition-none';
const PANEL = 'rounded-2xl border border-slate-200/80 bg-white/90 p-8 backdrop-blur-md lg:p-10';

export const AboutPage: React.FC<{
  currentPath: string;
  navigate: (to: string) => void;
  onSignIn: () => void;
}> = ({ currentPath, navigate, onSignIn }) => (
  <PublicLayout currentPath={currentPath} navigate={navigate} onSignIn={onSignIn}>
    <section className="mx-auto max-w-5xl bg-transparent px-5 pb-12 pt-16 sm:px-8 lg:pt-24">
      <Reveal>
        <h1 className="text-4xl font-bold leading-[1.1] tracking-[-0.03em] text-slate-950 sm:text-5xl">
          Accurate accounting for Nepali enterprises
        </h1>
        <p className="mt-5 max-w-3xl text-base leading-relaxed text-slate-600 sm:text-[17px]">
          Zeyks Book is a web-based double-entry bookkeeping app for businesses in Nepal. It supports Bikram Sambat and Gregorian dates, NPR amounts, and printable A4 reports. The interactive demo lets you explore sample books before you sign in.
        </p>
      </Reveal>
    </section>

    <section className="mx-auto max-w-5xl bg-transparent px-5 pb-10 sm:px-8">
      <div className="border-t border-slate-200/80 pt-10">
        <h2 className="mb-6 text-[11px] font-semibold uppercase tracking-[0.14em] text-[#178664]">Core Principles</h2>
        <div className="grid grid-cols-1 gap-5 md:grid-cols-3 lg:gap-6">
          {PRINCIPLES.map(({ title, body }, index) => (
            /* Hover is read from this wrapper, which never moves, so the card
               cannot lift out from under the cursor and flicker. */
            <div key={title} className="group relative flex min-w-0 hover:z-20">
              <Reveal delay={index * 70} className="flex w-full min-w-0">
                {/* will-change is dropped on hover, or the enlarged text stays blurry. */}
                <article className={`relative flex w-full min-w-0 flex-col overflow-hidden rounded-2xl border border-slate-200/80 bg-white/90 p-7 backdrop-blur-md transition-[transform,box-shadow,border-color,background-color] duration-300 will-change-transform group-hover:transform-[translateY(-8px)_scale(1.03)] group-hover:border-slate-300 group-hover:bg-white/95 group-hover:shadow-[0_24px_55px_-20px_rgba(15,23,42,0.14)] group-hover:will-change-auto lg:p-8 ${EASE}`}>
                  <CardRibbon
                    id={`about-ribbon-${index}`}
                    className={`h-28 opacity-0 transition-opacity duration-300 group-hover:opacity-100 ${EASE}`}
                    linesClassName="[animation-play-state:paused] group-hover:[animation-play-state:running]"
                  />
                  <span aria-hidden="true" className="relative z-10 mb-6 select-none text-4xl font-normal tracking-tight text-slate-300">
                    {`0${index + 1}.`}
                  </span>
                  <h3 className="relative z-10 text-lg font-bold tracking-tight text-slate-950">{title}</h3>
                  <p className="relative z-10 mt-2.5 text-sm leading-relaxed text-slate-600">{body}</p>
                </article>
              </Reveal>
            </div>
          ))}
        </div>
      </div>
    </section>

    <section className="mx-auto max-w-5xl bg-transparent px-5 py-6 sm:px-8">
      <Reveal>
        <div className={PANEL}>
          <h2 className="text-xl font-bold tracking-[-0.02em] text-slate-950 sm:text-2xl">Designed with precision</h2>
          <p className="mt-3 max-w-4xl text-sm leading-relaxed text-slate-600 sm:text-[15px]">
            Zeyks Book stores business records in Google Cloud Firestore, a managed cloud database, and signs in with Google through Firebase Authentication. Posted journal entries and settlements follow the app's accounting rules. Downloadable JSON backups are available in Settings; restore and a published recovery guarantee are not available. A4 reports are provided as working documents, and should be reviewed with an accountant before statutory use.
          </p>
          <button
            type="button"
            onClick={onSignIn}
            className={`mt-7 inline-flex items-center justify-center gap-1.5 rounded-full bg-[#178664] px-6 py-3 text-sm font-semibold text-white transition-all duration-200 hover:-translate-y-px hover:bg-[#126B50] hover:shadow-[0_8px_20px_-8px_rgba(23,134,100,0.45)] active:scale-[0.98] motion-reduce:hover:translate-y-0 motion-reduce:active:scale-100 ${EASE}`}
          >
            Start using Zeyks Book <span aria-hidden="true">&rarr;</span>
          </button>
        </div>
      </Reveal>
    </section>

    <section className="mx-auto max-w-5xl bg-transparent px-5 pb-24 pt-6 sm:px-8">
      <Reveal>
        <div className={`${PANEL} grid grid-cols-1 gap-8 md:grid-cols-2 lg:gap-12`}>
          <div>
            <h2 className="text-base font-bold tracking-tight text-slate-950">Company and service details</h2>
            <p className="mt-2.5 text-sm leading-relaxed text-slate-600">
              Zeyks Book is built and supported from Janakpur, with a branch in Biratnagar. It does not currently publish a registered company identity, uptime guarantee, or recovery-time commitment.
            </p>
          </div>
          <div>
            <h2 className="text-base font-bold tracking-tight text-slate-950">Before subscribing</h2>
            <p className="mt-2.5 text-sm leading-relaxed text-slate-600">
              Try the sample demo, confirm the trial and refund terms with us, and check whether a downloadable JSON backup meets your recovery needs. Restore is not available yet.
            </p>
            <a href="/contact" className="mt-4 inline-flex items-center gap-1.5 text-sm font-semibold text-[#178664] transition-colors duration-200 hover:text-[#126B50]">
              Ask about your requirements <span aria-hidden="true">&rarr;</span>
            </a>
          </div>
        </div>
      </Reveal>
    </section>
  </PublicLayout>
);
