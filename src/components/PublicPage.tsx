import React from 'react';
import { Reveal } from './Reveal';

/* The parts the guide and policy pages share, in the home page's style. */

const PILL = 'ease-smooth inline-flex h-12 items-center justify-center gap-2 rounded-full px-6 text-[15px] font-semibold transition-[translate,scale,background-color,border-color,box-shadow] duration-300 active:scale-[0.98] motion-reduce:transition-none';
export const PRIMARY = `${PILL} bg-brand text-white shadow-[0_10px_24px_-4px_var(--brand-glow)] hover:-translate-y-0.5 hover:bg-brand-hover hover:shadow-[0_16px_32px_-4px_var(--brand-glow)] motion-reduce:hover:translate-y-0`;
export const SECONDARY = `${PILL} border border-slate-300 bg-white text-slate-900 hover:border-slate-400 hover:bg-slate-50`;
export const PANEL = 'rounded-2xl border border-slate-200/80 bg-white/90 backdrop-blur-md';

/** A real link that opens inside the app on a plain click, and in a new tab when asked to. */
export const PageLink: React.FC<{
  href: string; onOpen: () => void; className: string; children: React.ReactNode;
}> = ({ href, onOpen, className, children }) => (
  <a
    href={href}
    className={className}
    onClick={(event) => {
      if (event.button !== 0 || event.metaKey || event.ctrlKey || event.shiftKey || event.altKey) return;
      event.preventDefault();
      onOpen();
    }}
  >
    {children}
  </a>
);

export const PageHero: React.FC<{
  eyebrow: string; title: string; lead: string; children?: React.ReactNode;
}> = ({ eyebrow, title, lead, children }) => (
  <header className="mx-auto max-w-4xl bg-transparent px-5 pb-12 pt-16 text-center sm:px-8 lg:pt-24">
    <p className="hero-rise text-[11px] font-semibold uppercase tracking-[0.14em] text-[#178664]">{eyebrow}</p>
    <h1 className="hero-rise mx-auto mt-3 max-w-3xl text-balance text-4xl font-bold leading-[1.08] tracking-[-0.04em] text-slate-950 sm:text-5xl lg:text-[56px]">
      {title}
    </h1>
    <p className="hero-rise mx-auto mt-5 max-w-2xl text-pretty text-base leading-relaxed text-slate-600 [animation-delay:60ms] sm:text-[17px]">
      {lead}
    </p>
    {children && (
      <div className="hero-rise mt-7 flex flex-wrap items-center justify-center gap-3 [animation-delay:120ms]">{children}</div>
    )}
  </header>
);

/** One topic: its heading on the left, what it says on the right. */
export const PageSection: React.FC<{ heading: string; children: React.ReactNode }> = ({ heading, children }) => (
  <Reveal>
    <section className={`${PANEL} grid grid-cols-1 gap-4 p-7 sm:p-9 lg:grid-cols-12 lg:gap-10`}>
      <h2 className="text-balance text-xl font-bold leading-snug tracking-[-0.02em] text-slate-950 lg:col-span-4">{heading}</h2>
      <div className="min-w-0 space-y-4 text-[15px] leading-relaxed text-slate-600 lg:col-span-8">{children}</div>
    </section>
  </Reveal>
);

export const DashItem: React.FC<{ children: React.ReactNode }> = ({ children }) => (
  <li className="flex gap-3">
    <span aria-hidden="true" className="shrink-0 text-slate-400">—</span>
    <span className="min-w-0">{children}</span>
  </li>
);
