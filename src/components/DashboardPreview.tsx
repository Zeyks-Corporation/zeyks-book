import React from 'react';
import desktopShot from '../assets/dashboard-desktop.webp';
import phoneShot from '../assets/dashboard-phone.webp';

/**
 * The app's own dashboard, photographed from `/demo` and not drawn for this page.
 * Take both pictures again when that screen changes.
 */
export const DashboardPreview: React.FC = () => (
  <figure>
    <div className="mx-auto max-w-[390px] overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-[0_32px_80px_-24px_rgba(15,23,42,0.22)] sm:max-w-none">
      <picture>
        <source media="(max-width: 639px)" srcSet={phoneShot} width={780} height={1778} />
        <img
          src={desktopShot} width={2560} height={1372} className="block h-auto w-full"
          alt="The Zeyks Book dashboard: revenue, gross profit, operating expenses and net profit in NPR, a chart of revenue and expenses for each Nepali month, and the cash, bank, receivable, payable and VAT balances."
        />
      </picture>
    </div>
    <figcaption className="mt-4 text-center text-[13px] text-slate-500">
      The Zeyks Book dashboard, shown with sample books.
    </figcaption>
  </figure>
);
