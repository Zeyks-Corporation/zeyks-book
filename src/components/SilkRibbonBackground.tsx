import React from 'react';

const LINES = 26;

/* One curve, swept sideways: `t` moves each control point by a different amount,
   so the lines gather and fan out like silk instead of running dead parallel. */
const STRANDS = Array.from({ length: LINES }, (_, index) => {
  const t = index / (LINES - 1);
  const swell = Math.sin(Math.PI * t);
  const y = (from: number, travel: number) => (from + travel * t).toFixed(1);
  return {
    d: `M-120 ${y(740, 150)}C180 ${y(830, -60)} 430 ${y(560, 160)} 720 ${y(400, 110)}S1210 ${y(230, 10)} 1560 ${y(-10, 150)}`,
    opacity: (0.16 + 0.32 * swell).toFixed(2),
    width: (0.9 + 0.5 * swell).toFixed(2),
  };
});

/**
 * The silk ribbon behind every screen. Rendered once, in main.tsx, beside the
 * app rather than inside it. `lvh` keeps it from resizing when a phone's address
 * bar slides away mid-scroll. The drift lives in index.css.
 */
export const SilkRibbonBackground: React.FC = () => (
  <div aria-hidden="true" className="pointer-events-none fixed inset-x-0 top-0 z-0 h-lvh select-none overflow-hidden bg-white print:hidden">
    <svg
      viewBox="0 0 1440 900" preserveAspectRatio="xMidYMid slice" fill="none" focusable="false"
      className="silk-ribbon absolute -inset-[4%] h-[108%] w-[108%] max-w-none"
    >
      <defs>
        <linearGradient id="silk-ribbon-stroke" gradientUnits="userSpaceOnUse" x1="50" y1="0" x2="1390" y2="0">
          <stop offset="0" stopColor="#C2410C" stopOpacity="0" />
          <stop offset="0.18" stopColor="#C2410C" />
          <stop offset="0.36" stopColor="#D95D14" />
          <stop offset="0.58" stopColor="#F59E0B" />
          <stop offset="0.74" stopColor="#FBBF24" />
          <stop offset="0.88" stopColor="#FDE68A" />
          <stop offset="1" stopColor="#FDE68A" stopOpacity="0" />
        </linearGradient>
      </defs>
      <g stroke="url(#silk-ribbon-stroke)" strokeLinecap="round">
        {STRANDS.map(({ d, opacity, width }) => (
          <path key={d} d={d} strokeOpacity={opacity} strokeWidth={width} />
        ))}
      </g>
    </svg>
    {/* Soft white over the middle, where the words sit. */}
    <div className="absolute inset-0 bg-[radial-gradient(ellipse_at_center,rgba(255,255,255,0.45)_0%,rgba(255,255,255,0)_75%)]" />
  </div>
);
