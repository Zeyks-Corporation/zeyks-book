import React from 'react';
import { PublicLayout } from './PublicLayout';
import { DashItem, PANEL, PRIMARY, PageHero, PageLink, PageSection, SECONDARY } from './PublicPage';
import { IntentTool } from './IntentTools';
import { Reveal } from './Reveal';
import type { IntentPage as IntentPageData } from '../lib/intentPages';

/**
 * One intent page: the question a business goes looking for, answered on its own
 * address.
 *
 * The shape is fixed on purpose — hero, what it does, what it does *not* do,
 * questions, and a way to try it — so the four pages read as one product rather
 * than four separately-written articles, and so the "what this does not do"
 * block can never be dropped by accident when a page is added.
 *
 * The copy comes from `lib/intentPages.ts`, which is also where the router and
 * the document metadata read it from.
 */
const WORDS = {
  en: {
    demo: 'Try it with sample books', plans: 'See the plans', questions: 'Questions this page answers',
    talk: 'Talk to someone in Janakpur or Biratnagar',
    ask: 'Ask about the demo, a plan, where your records live, or whether this is the right shape for your business before you pay for it.',
    contact: 'Contact us', signIn: 'Sign in',
  },
  ne: {
    demo: 'डेमो हेर्नुहोस्', plans: 'योजना र मूल्य', questions: 'धेरै सोधिने प्रश्न',
    talk: 'जनकपुर वा विराटनगरमा कुरा गर्नुहोस्',
    ask: 'डेमो, योजना वा तपाईंको व्यवसायका लागि यो ठीक छ कि छैन भन्नेबारे पैसा तिर्नुअघि सोध्नुहोस्।',
    contact: 'सम्पर्क गर्नुहोस्', signIn: 'साइन इन',
  },
};

export const IntentPageView: React.FC<{
  page: IntentPageData;
  currentPath: string;
  navigate: (to: string) => void;
  onSignIn: () => void;
}> = ({ page, currentPath, navigate, onSignIn }) => {
  const words = WORDS[page.lang ?? 'en'];
  return (
  <PublicLayout currentPath={currentPath} navigate={navigate} onSignIn={onSignIn}>
    <article lang={page.lang}>
      <PageHero eyebrow={page.eyebrow} title={page.h1} lead={page.lead}>
        <PageLink href="/demo" onOpen={() => navigate('/demo')} className={PRIMARY}>
          {words.demo} <span aria-hidden="true">&rarr;</span>
        </PageLink>
        <PageLink href="/pricing" onOpen={() => navigate('/pricing')} className={SECONDARY}>
          {words.plans}
        </PageLink>
      </PageHero>

      {page.tool && <IntentTool tool={page.tool} />}

      <div className="mx-auto max-w-5xl space-y-5 bg-transparent px-5 sm:px-8">
        {page.sections.map((section) => (
          <PageSection key={section.heading} heading={section.heading}>
            {section.paragraphs.map((paragraph) => <p key={paragraph}>{paragraph}</p>)}
            {section.bullets && (
              <ul className="space-y-3">
                {section.bullets.map((item) => <DashItem key={item}>{item}</DashItem>)}
              </ul>
            )}
          </PageSection>
        ))}

        {/* The honest edge of the product, on every page, in the same place. */}
        <PageSection heading={page.notForHeading}>
          <ul className="space-y-3">
            {page.notFor.map((item) => <DashItem key={item}>{item}</DashItem>)}
          </ul>
        </PageSection>
      </div>

      <section className="mx-auto max-w-5xl bg-transparent px-5 py-20 sm:px-8 lg:py-24">
        <h2 className="mb-12 text-center text-2xl font-bold tracking-[-0.025em] text-slate-950 sm:text-3xl">
          {words.questions}
        </h2>
        <div className="grid grid-cols-1 gap-5 sm:grid-cols-2">
          {page.faqs.map(({ q, a }, index) => (
            <Reveal key={q} delay={(index % 2) * 60} className="flex min-w-0 sm:last:odd:col-span-2">
              <div className={`${PANEL} w-full p-6 sm:p-7`}>
                <h3 className="text-[15px] font-semibold leading-snug text-slate-950">{q}</h3>
                <p className="mt-3 text-sm leading-relaxed text-slate-600">{a}</p>
              </div>
            </Reveal>
          ))}
        </div>
      </section>

      <section className="mx-auto max-w-5xl bg-transparent px-5 pb-24 sm:px-8">
        <Reveal>
          <div className={`${PANEL} p-8 text-center sm:p-12`}>
            <h2 className="text-balance text-2xl font-bold tracking-[-0.025em] text-slate-950 sm:text-3xl">{words.talk}</h2>
            <p className="mx-auto mt-4 max-w-xl text-pretty text-[15px] leading-relaxed text-slate-600">
              {words.ask}
            </p>
            <div className="mt-7 flex flex-wrap justify-center gap-3">
              <PageLink href="/contact" onOpen={() => navigate('/contact')} className={PRIMARY}>{words.contact}</PageLink>
              <button type="button" onClick={onSignIn} className={SECONDARY}>{words.signIn}</button>
            </div>
          </div>
        </Reveal>
      </section>
    </article>
  </PublicLayout>
  );
};
