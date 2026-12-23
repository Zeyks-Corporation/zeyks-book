import React, { useEffect, useRef, useState } from 'react';
import desktopShot from '../assets/dashboard-desktop.webp';
import phoneShot from '../assets/dashboard-phone.webp';

/**
 * The app's own dashboard, running in the page.
 *
 * A picture of `/demo` shows first, so the landing page stays light. Pointing at
 * it with a mouse or pressing it loads the real demo in the same place. Take both
 * pictures again when that screen changes.
 */
export const DashboardPreview: React.FC = () => {
  const [wanted, setWanted] = useState(false);
  const [live, setLive] = useState(false);
  const frame = useRef<HTMLIFrameElement>(null);
  /** Pressed by keyboard or tap: move focus along once the demo is there. */
  const pressed = useRef(false);

  useEffect(() => {
    if (!wanted || live) return undefined;
    // The frame's `load` event fires before its first screen is drawn.
    const timer = window.setInterval(() => {
      if (frame.current?.contentDocument?.querySelector('main section')) setLive(true);
    }, 100);
    return () => window.clearInterval(timer);
  }, [wanted, live]);

  useEffect(() => {
    const element = frame.current;
    const inside = element?.contentWindow;
    if (!live || !element || !inside) return undefined;
    if (pressed.current) element.focus({ preventScroll: true });
    // Somebody scrolling down the page must not get stuck in the dashboard, so
    // the wheel moves the page until they have clicked inside it.
    let engaged = pressed.current;
    const engage = () => { engaged = true; };
    const release = () => { engaged = false; };
    const wheel = (event: WheelEvent) => {
      if (engaged || event.ctrlKey) return;
      event.preventDefault();
      const unit = event.deltaMode === 1 ? 16 : event.deltaMode === 2 ? window.innerHeight : 1;
      window.scrollBy({ top: event.deltaY * unit, behavior: 'instant' });
    };
    inside.addEventListener('pointerdown', engage);
    inside.addEventListener('wheel', wheel, { passive: false });
    element.addEventListener('pointerleave', release);
    return () => {
      inside.removeEventListener('pointerdown', engage);
      inside.removeEventListener('wheel', wheel);
      element.removeEventListener('pointerleave', release);
    };
  }, [live]);

  return (
    <figure>
      <div
        onPointerEnter={(event) => { if (event.pointerType === 'mouse') setWanted(true); }}
        className="relative mx-auto max-w-[390px] overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-[0_32px_80px_-24px_rgba(15,23,42,0.22)] lg:max-w-none"
      >
        <picture>
          <source media="(max-width: 1023px)" srcSet={phoneShot} width={780} height={1606} />
          <img
            src={desktopShot} width={2560} height={1200} className="block h-auto w-full" aria-hidden={live || undefined}
            alt="The Zeyks Book dashboard: revenue, gross profit, expenses and net profit for fiscal year 2083/84, then cash, bank, receivable, payable and VAT balances in NPR."
          />
        </picture>
        {wanted && (
          <iframe
            ref={frame} src="/demo" title="Zeyks Book demo with sample books" inert={!live}
            className={`absolute inset-0 h-full w-full bg-white transition-opacity duration-300 motion-reduce:transition-none ${live ? 'opacity-100' : 'opacity-0'}`}
          />
        )}
        {!live && (
          <button
            type="button" aria-busy={wanted}
            onClick={() => { pressed.current = true; setWanted(true); }}
            className="absolute inset-0 flex cursor-pointer items-end justify-center pb-6"
          >
            <span className="rounded-full bg-brand px-5 py-3 text-[14px] font-semibold text-white shadow-[0_10px_24px_-4px_var(--brand-glow)]">
              {wanted ? 'Opening the dashboard…' : 'Try the dashboard'}
            </span>
          </button>
        )}
      </div>
      <figcaption className="mt-4 text-center text-[13px] text-slate-500">
        The Zeyks Book dashboard with sample books. Click around; nothing you change is saved.
      </figcaption>
    </figure>
  );
};
