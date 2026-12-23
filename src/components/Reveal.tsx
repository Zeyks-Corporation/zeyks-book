import React from 'react';
import { REVEAL, REVEALED, useInView } from '../lib/useInView';

/** Fades and lifts its content in, the first time it scrolls into view. */
export const Reveal: React.FC<{ delay?: number; className?: string; children: React.ReactNode }> = ({ delay = 0, className = '', children }) => {
  const { ref, inView } = useInView<HTMLDivElement>(0.1);
  return (
    <div
      ref={ref}
      style={{ transitionDelay: `${delay}ms` }}
      className={`${REVEAL} duration-500 ${className} ${inView ? REVEALED : 'translate-y-3.5 opacity-0'}`}
    >
      {children}
    </div>
  );
};
