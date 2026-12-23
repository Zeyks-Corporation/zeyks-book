import React from 'react';
import desktopShot from '../assets/dashboard-desktop.webp';
import phoneShot from '../assets/dashboard-phone.webp';
import { ChevronLeftIcon, ChevronRightIcon, LockIcon } from './PublicIcons';

/**
 * The app's own dashboard in a Mac window, or in an iPhone on small screens.
 *
 * Both are untouched screenshots of `/demo`, the address the window shows. Only
 * the frames are drawn here. Take both again when that screen changes.
 */
export const DashboardPreview: React.FC = () => (
  <figure>
    {/* iPhone */}
    <div className="mx-auto max-w-[330px] rounded-[52px] bg-[#1d1d1f] p-[10px] shadow-[0_40px_80px_-28px_rgba(0,0,0,0.45)] ring-1 ring-inset ring-white/20 sm:hidden">
      <div className="relative overflow-hidden rounded-[42px] bg-white">
        <div aria-hidden="true" className="flex h-[46px] items-center justify-center">
          <span className="h-[25px] w-[88px] rounded-full bg-black" />
        </div>
        <img
          src={phoneShot} width={780} height={1596} loading="lazy" className="block h-auto w-full"
          alt="The Zeyks Book dashboard on a phone: revenue, gross profit, operating expenses and net profit in NPR, and a chart by Nepali month."
        />
        <div aria-hidden="true" className="absolute inset-x-0 bottom-2 flex justify-center">
          <span className="h-[5px] w-[112px] rounded-full bg-black" />
        </div>
      </div>
    </div>

    {/* Mac window */}
    <div className="hidden overflow-hidden rounded-[14px] bg-white shadow-[0_0_0_1px_rgba(0,0,0,0.12),0_50px_100px_-30px_rgba(0,0,0,0.38),0_20px_40px_-24px_rgba(0,0,0,0.22)] sm:block">
      <div aria-hidden="true" className="grid h-[52px] grid-cols-[1fr_auto_1fr] items-center border-b border-black/10 bg-[#f6f6f6] px-5">
        <div className="flex items-center gap-2 text-[#6e6e73]">
          <span className="h-3 w-3 rounded-full bg-[#ff5f57] ring-1 ring-inset ring-black/10" />
          <span className="h-3 w-3 rounded-full bg-[#febc2e] ring-1 ring-inset ring-black/10" />
          <span className="h-3 w-3 rounded-full bg-[#28c840] ring-1 ring-inset ring-black/10" />
          <ChevronLeftIcon size={18} className="ml-5" />
          <ChevronRightIcon size={18} className="opacity-40" />
        </div>
        <div className="flex h-[30px] w-64 items-center justify-center gap-1.5 rounded-[8px] bg-black/[0.06] text-[13px] text-[#1d1d1f] lg:w-[420px]">
          <LockIcon size={12} className="text-[#6e6e73]" />
          zeyksbook.app/demo
        </div>
      </div>
      <img
        src={desktopShot} width={2560} height={1372} loading="lazy" className="block h-auto w-full"
        alt="The Zeyks Book dashboard: revenue, gross profit, operating expenses and net profit in NPR, a chart of revenue and expenses for each Nepali month, and the cash, bank, receivable, payable and VAT balances."
      />
    </div>

    <figcaption className="mt-6 text-center text-[13px] text-slate-500">
      A real screenshot of the Zeyks Book demo. The figures are sample data.
    </figcaption>
  </figure>
);
