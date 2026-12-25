import React, { useEffect, useRef, useState } from 'react';
import { INTENT_PAGES } from '../lib/intentPages';
import { useInView } from '../lib/useInView';
import { HIMALAYA } from './himalaya';

const NAV_LINKS = [
  { path: '/demo', label: 'Demo' },
  { path: '/pricing', label: 'Pricing' },
  { path: '/about', label: 'About' },
  { path: '/contact', label: 'Contact' },
] as const;

const CTA = 'inline-flex items-center justify-center rounded-full bg-[#178664] px-6 py-2.5 text-[14px] font-semibold text-white whitespace-nowrap transition-all duration-200 ease-[cubic-bezier(0.22,1,0.36,1)] hover:-translate-y-px hover:bg-[#126B50] hover:shadow-[0_6px_18px_-6px_rgba(23,134,100,0.45)] active:scale-[0.98] motion-reduce:transition-none motion-reduce:hover:translate-y-0 motion-reduce:active:scale-100';

export const PublicLayout: React.FC<{
  currentPath: string;
  navigate: (to: string) => void;
  onSignIn: () => void;
  children: React.ReactNode;
}> = ({ currentPath, navigate, onSignIn, children }) => {
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);

  const [scrolled, setScrolled] = useState(false);
  const headerRef = useRef<HTMLElement>(null);

  useEffect(() => {
    const onScroll = () => setScrolled(window.scrollY > 16);
    onScroll();
    window.addEventListener('scroll', onScroll, { passive: true });
    return () => window.removeEventListener('scroll', onScroll);
  }, []);

  useEffect(() => {
    if (!mobileMenuOpen) return;
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') setMobileMenuOpen(false);
    };
    const onPointerDown = (event: PointerEvent) => {
      if (!headerRef.current?.contains(event.target as Node)) setMobileMenuOpen(false);
    };
    window.addEventListener('keydown', onKeyDown);
    window.addEventListener('pointerdown', onPointerDown);
    return () => {
      window.removeEventListener('keydown', onKeyDown);
      window.removeEventListener('pointerdown', onPointerDown);
    };
  }, [mobileMenuOpen]);

  const followLink = (event: React.MouseEvent<HTMLAnchorElement>, path: string) => {
    if (event.button !== 0 || event.metaKey || event.ctrlKey || event.shiftKey || event.altKey) return;
    event.preventDefault();
    setMobileMenuOpen(false);
    navigate(path);
  };

  return (
    <div className="min-h-screen text-[var(--label)]">
      {/* ── Floating navigation bar ── */}
      <header ref={headerRef} className="pointer-events-none sticky top-0 z-50 w-full px-4 pt-3 sm:px-6 sm:pt-4 lg:px-8">
        <div className="relative mx-auto w-full max-w-[1440px]">
          <div
            className={`pointer-events-auto h-16 w-full rounded-full border border-slate-200/80 bg-white/90 px-5 backdrop-blur-md transition-shadow duration-300 ease-[cubic-bezier(0.22,1,0.36,1)] motion-reduce:transition-none sm:px-8 lg:px-10 ${
              scrolled ? 'shadow-[0_2px_14px_-8px_rgba(15,23,42,0.16)]' : 'shadow-[0_4px_24px_-12px_rgba(15,23,42,0.08)]'
            }`}
          >
            <div className="flex h-full items-center justify-between md:grid md:grid-cols-3">
              <a
                href="/"
                onClick={(event) => followLink(event, '/')}
                className="inline-flex min-h-[44px] items-center gap-2.5 justify-self-start rounded-lg transition-opacity duration-200 hover:opacity-80 motion-reduce:transition-none"
                aria-label="Zeyks Book home"
              >
                <img src="/zeyks-mark.webp" alt="" width={345} height={430} className="h-8 w-auto shrink-0 mix-blend-multiply" />
                <span className="text-[15px] font-bold tracking-[0.14em] text-slate-950">ZEYKS</span>
              </a>

              <nav aria-label="Public pages" className="hidden items-center justify-center gap-8 md:flex lg:gap-10">
                {NAV_LINKS.map(({ path, label }) => {
                  const active = currentPath === path;
                  return (
                    <a
                      key={path}
                      href={path}
                      onClick={(event) => followLink(event, path)}
                      aria-current={active ? 'page' : undefined}
                      className={`inline-flex min-h-[44px] items-center whitespace-nowrap text-[14px] font-medium transition-colors duration-200 hover:text-slate-950 motion-reduce:transition-none ${
                        active ? 'text-slate-950' : 'text-slate-600'
                      }`}
                    >
                      {label}
                    </a>
                  );
                })}
              </nav>

              <button type="button" onClick={onSignIn} className={`${CTA} max-md:hidden justify-self-end`}>
                Sign up
              </button>

              <button
                type="button"
                onClick={() => setMobileMenuOpen((prev) => !prev)}
                className="-mr-2.5 flex h-11 w-11 items-center justify-center rounded-full text-slate-950 md:hidden"
                aria-label={mobileMenuOpen ? 'Close navigation menu' : 'Open navigation menu'}
                aria-expanded={mobileMenuOpen}
                aria-controls="public-mobile-menu"
              >
                <svg
                  viewBox="0 0 24 24" width={24} height={24} fill="none" stroke="currentColor"
                  strokeWidth={1.5} strokeLinecap="round" aria-hidden="true" focusable="false"
                >
                  {[{ y: 9, open: 'translate-y-[3px] rotate-45' }, { y: 15, open: '-translate-y-[3px] -rotate-45' }].map(({ y, open }) => (
                    <path
                      key={y}
                      d={`M4 ${y}h16`}
                      style={{ transformOrigin: `12px ${y}px` }}
                      className={`transition-[translate,rotate] duration-300 ease-[cubic-bezier(0.22,1,0.36,1)] motion-reduce:transition-none ${mobileMenuOpen ? open : ''}`}
                    />
                  ))}
                </svg>
              </button>
            </div>
          </div>

          {/* Mobile menu. Floats under the bar, so opening it never moves the page. */}
          <div
            id="public-mobile-menu"
            inert={!mobileMenuOpen}
            className={`absolute inset-x-0 top-full mt-2 rounded-2xl border border-slate-200/80 bg-white p-4 shadow-lg transition-[opacity,translate,visibility] duration-300 ease-[cubic-bezier(0.22,1,0.36,1)] motion-reduce:transition-none md:hidden ${
              mobileMenuOpen ? 'pointer-events-auto visible translate-y-0 opacity-100' : 'invisible -translate-y-2 opacity-0'
            }`}
          >
            <nav aria-label="Public pages, mobile" className="flex flex-col">
              {NAV_LINKS.map(({ path, label }) => {
                const active = currentPath === path;
                return (
                  <a
                    key={path}
                    href={path}
                    onClick={(event) => followLink(event, path)}
                    aria-current={active ? 'page' : undefined}
                    className={`flex min-h-[48px] items-center px-2 text-[15px] font-medium transition-colors duration-200 hover:text-slate-950 motion-reduce:transition-none ${
                      active ? 'text-slate-950' : 'text-slate-600'
                    }`}
                  >
                    {label}
                  </a>
                );
              })}
            </nav>
            <button
              type="button"
              onClick={() => { setMobileMenuOpen(false); onSignIn(); }}
              className={`${CTA} mt-3 min-h-[44px] w-full`}
            >
              Sign up
            </button>
          </div>
        </div>
      </header>

      {/* ── Page Content ── */}
      <main>{children}</main>

      <PublicFooter followLink={followLink} />
    </div>
  );
};

type FollowLink = (event: React.MouseEvent<HTMLAnchorElement>, path: string) => void;

const FOOTER_COLUMNS = [
  { heading: 'Platform', links: [{ path: '/', label: 'Overview' }, { path: '/pricing', label: 'Pricing' }] },
  // One link per intent page, so the guides are reachable from every public
  // surface and carry PageRank from all of them.
  { heading: 'Guides', links: INTENT_PAGES.map(({ path, navLabel }) => ({ path, label: navLabel })) },
  { heading: 'Company', links: [{ path: '/about', label: 'About Us' }, { path: '/contact', label: 'Contact' }] },
  { heading: 'Legal', links: [{ path: '/privacy', label: 'Privacy Policy' }, { path: '/terms', label: 'Terms of Service' }] },
];

const PublicFooter: React.FC<{ followLink: FollowLink }> = ({ followLink }) => {
  const { ref, inView } = useInView<HTMLElement>(0.1);

  return (
    <footer ref={ref} className="relative z-10 w-full overflow-hidden border-t border-slate-200/80 bg-white/60 backdrop-blur-[2px]">
      {/* The drawing is wider than the screen; centring it here lets both edges run off. */}
      <div
        aria-hidden="true"
        className={`ease-smooth pointer-events-none absolute inset-0 z-0 flex select-none items-end justify-center overflow-hidden transition-[opacity,translate] duration-700 motion-reduce:translate-y-0 motion-reduce:transition-none print:hidden ${
          inView ? 'translate-y-0 opacity-35' : 'translate-y-2.5 opacity-0'
        }`}
      >
        <pre className="w-max shrink-0 whitespace-pre bg-[linear-gradient(100deg,#178664_8%,#64748B_42%,#64748B_52%,#F59E0B_74%,#D95D14_94%)] bg-[length:100vw_100%] bg-clip-text bg-center bg-no-repeat text-left font-mono text-[6px] leading-[1.08] tracking-[0.08em] text-transparent [mask-image:linear-gradient(to_bottom,rgba(0,0,0,0.1)_0%,rgba(0,0,0,0.85)_40%,rgba(0,0,0,0.6)_85%,rgba(0,0,0,0)_100%)] sm:text-[8px] md:text-[10px] lg:text-[11px]">
          {HIMALAYA}
        </pre>
      </div>

      <div className="relative z-10 mx-auto max-w-[1400px] px-5 pb-8 pt-16 sm:px-8 lg:px-12 lg:pt-20">
        <div className="grid grid-cols-1 gap-10 md:grid-cols-12 lg:gap-8">
          <div className="md:col-span-4">
            <div className="flex items-center gap-2.5">
              <img src="/zeyks-mark.webp" alt="" width={345} height={430} className="h-10 w-auto shrink-0 mix-blend-multiply" />
              <span className="text-xl font-bold tracking-[0.14em] text-slate-950">ZEYKS</span>
            </div>
            <p className="mt-4 max-w-xs text-sm leading-relaxed text-slate-600">
              Double-entry bookkeeping for Nepali businesses, with Bikram Sambat dates, NPR amounts, and printable A4 reports.
            </p>
          </div>

          <div className="grid grid-cols-2 gap-8 sm:grid-cols-4 md:col-span-8">
            {FOOTER_COLUMNS.map(({ heading, links }) => (
              <div key={heading}>
                <h3 className="mb-4 text-xs font-semibold uppercase tracking-[0.08em] text-slate-600">{heading}</h3>
                <ul className="space-y-2.5">
                  {links.map(({ path, label }) => (
                    <li key={path}>
                      <a
                        href={path}
                        onClick={(event) => followLink(event, path)}
                        className="inline-block text-sm text-slate-600 transition-colors duration-200 hover:text-brand-hover"
                      >
                        {label}
                      </a>
                    </li>
                  ))}
                </ul>
              </div>
            ))}
          </div>
        </div>

        <div className="mt-14 border-t border-slate-200/80 pt-6 text-xs text-slate-600">
          <p>© {new Date().getFullYear()} Zeyks Book · Janakpur and Biratnagar, Nepal</p>
        </div>
      </div>
    </footer>
  );
};
