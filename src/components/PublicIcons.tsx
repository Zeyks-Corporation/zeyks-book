import React from 'react';

/**
 * Inline icons for the public pages: 24-unit grid, 1.5px stroke, inherits
 * `currentColor`. Decorative by default — the text beside them names the thing.
 */
export type IconProps = { size?: number; stroke?: number; className?: string };

const icon = (paths: React.ReactNode): React.FC<IconProps> =>
  function PublicIcon({ size = 16, stroke = 1.5, className = '' }) {
    return (
      <svg
        viewBox="0 0 24 24" width={size} height={size} fill="none" stroke="currentColor"
        strokeWidth={stroke} strokeLinecap="round" strokeLinejoin="round"
 className={`shrink-0 ${className}`}
        aria-hidden="true" focusable="false"
      >
        {paths}
      </svg>
    );
  };

export const ArrowRightIcon = icon(<path d="M4.5 12h15M13.5 6l6 6-6 6" />);
export const ChevronLeftIcon = icon(<path d="M15 5l-7 7 7 7" />);
export const ChevronRightIcon = icon(<path d="M9 5l7 7-7 7" />);
export const CheckIcon = icon(<path d="M5 12.5l4.5 4.5L19 7.5" />);
export const ShieldCheckIcon = icon(
  <><path d="M12 3l7.5 2.8v5.4c0 4.7-3 8-7.5 9.8-4.5-1.8-7.5-5.1-7.5-9.800V5.800L12 3z" /><path d="M8.8 12l2.3 2.3 4.2-4.4" /></>,
);
export const ScaleIcon = icon(
  <><path d="M12 3.500v17M8 20.500h8M5 7l7-1.500L19 7" /><path d="M5 7l-2.8 7a3 3 0 0 0 5.6 0L5 7zM19 7l-2.8 7a3 3 0 0 0 5.6 0L19 7z" /></>,
);
export const StatementIcon = icon(
  <><path d="M6 3h8.500L19 7.500V21H6a1 1 0 0 1-1-1V4a1 1 0 0 1 1-1z" /><path d="M14 3v5h5M8.5 12.500h7M8.5 16.500h7" /></>,
);
export const PartialIcon = icon(
  <><circle cx="12" cy="12" r="9" /><path d="M12 3a9 9 0 0 1 0 18z" fill="currentColor" /></>,
);
export const LockIcon = icon(
  <><rect x="5" y="11" width="14" height="9.5" rx="2" /><path d="M8 11V8a4 4 0 0 1 8 0v3" /></>,
);
export const DashboardIcon = icon(
  <><rect x="4" y="4" width="6.5" height="6.5" rx="1.2" /><rect x="13.5" y="4" width="6.5" height="6.5" rx="1.2" /><rect x="4" y="13.5" width="6.5" height="6.5" rx="1.2" /><rect x="13.5" y="13.5" width="6.5" height="6.5" rx="1.2" /></>,
);
export const LedgerIcon = icon(
  <path d="M12 6.500C10 5 7 4.5 3.5 4.500v14c3.5 0 6.5.5 8.5 2 2-1.5 5-2 8.5-2v-14c-3.5 0-6.5.5-8.5 2zM12 6.500v14" />,
);
export const InvoiceIcon = icon(
  <><path d="M5.5 3.500l2.2 1.300L9.8 3.5 12 4.800l2.2-1.3 2.1 1.3 2.2-1.300v17l-2.2-1.3-2.1 1.300L12 19.200l-2.2 1.3-2.1-1.3-2.2 1.300v-17z" /><path d="M9 9.500h6M9 13.500h6" /></>,
);
export const ExpenseIcon = icon(
  <><rect x="3" y="6" width="18" height="12" rx="2" /><circle cx="12" cy="12" r="2.5" /><path d="M6.5 12h.01M17.5 12h.01" /></>,
);
export const ReportIcon = icon(<path d="M4 4v16h16M8.5 16v-4M12.5 16V8M16.5 16v-6" />);
export const SettingsIcon = icon(
  <><path d="M4 7h9M17 7h3M4 17h3M11 17h9" /><circle cx="15" cy="7" r="2" /><circle cx="9" cy="17" r="2" /></>,
);
export const SearchIcon = icon(<><circle cx="11" cy="11" r="6.5" /><path d="M16 16l4.5 4.5" /></>);
export const BellIcon = icon(
  <><path d="M6 10a6 6 0 0 1 12 0c0 5 2 6.5 2 6.500H4S6 15 6 10z" /><path d="M10 19.500a2.2 2.2 0 0 0 4 0" /></>,
);
export const HelpIcon = icon(
  <><circle cx="12" cy="12" r="9" /><path d="M9.5 9.500a2.5 2.5 0 1 1 3.6 2.200c-.7.4-1.1.9-1.1 1.800M12 16.500h.01" /></>,
);
export const UserIcon = icon(<><circle cx="12" cy="9" r="3.5" /><path d="M5 20c.8-3.8 3.5-5.5 7-5.500s6.2 1.7 7 5.5" /></>);
