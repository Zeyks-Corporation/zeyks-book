import React from 'react';

const LINES = 20;

/* The spread changes sign partway along, so the lines cross like a twisted ribbon. */
const STRANDS = Array.from({ length: LINES }, (_, index) => {
  const t = index / (LINES - 1);
  const y = (middle: number, spread: number) => (middle + spread * (t - 0.5)).toFixed(1);
  return {
    d: `M-40 ${y(84, 84)}C70 ${y(118, 74)} 140 ${y(114, 4)} 215 ${y(82, -46)}S330 ${y(40, -66)} 440 ${y(58, 44)}`,
    opacity: (0.22 + 0.33 * t).toFixed(2),
    width: (0.9 + 0.4 * t).toFixed(2),
  };
});

/**
 * The small silk ribbon across the top of a card. The card decides its height
 * and when it shows (`className`) and when the lines drift (`linesClassName`).
 * `id` names the gradient, so it must be unique on the page.
 */
export const CardRibbon: React.FC<{ id: string; className: string; linesClassName: string }> = ({ id, className, linesClassName }) => (
  <div
    aria-hidden="true"
    className={`pointer-events-none absolute inset-x-0 top-0 overflow-hidden rounded-t-2xl bg-[radial-gradient(ellipse_at_15%_45%,rgba(217,93,20,0.16),transparent_62%),radial-gradient(ellipse_at_80%_30%,rgba(253,230,138,0.45),transparent_65%)] ${className}`}
  >
    <svg viewBox="0 0 400 192" preserveAspectRatio="xMidYMid slice" fill="none" focusable="false" className="h-full w-full">
      <defs>
        <linearGradient id={id} gradientUnits="userSpaceOnUse" x1="0" y1="160" x2="400" y2="40">
          <stop offset="0.3" stopColor="#D95D14" />
          <stop offset="0.62" stopColor="#F59E0B" />
          <stop offset="1" stopColor="#FDE68A" />
        </linearGradient>
      </defs>
      <g className={`card-ribbon ${linesClassName}`} stroke={`url(#${id})`} strokeLinecap="round">
        {STRANDS.map(({ d, opacity, width }) => (
          <path key={d} d={d} strokeOpacity={opacity} strokeWidth={width} />
        ))}
      </g>
    </svg>
    <div className="absolute inset-0 bg-gradient-to-b from-transparent via-white/30 to-white" />
  </div>
);
