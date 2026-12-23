import { useEffect, useRef, useState } from 'react';

/* Classes for a scroll reveal. Reduced motion and print both skip straight to
   the finished state; the caller adds the hidden state and the duration. */
export const REVEAL = 'ease-smooth transition-[opacity,translate,scale] motion-reduce:translate-y-0 motion-reduce:scale-100 motion-reduce:opacity-100 motion-reduce:transition-none print:translate-y-0 print:scale-100 print:opacity-100';
export const REVEALED = 'translate-y-0 scale-100 opacity-100';

/** True from the first time the element scrolls into view; never goes back. */
export function useInView<T extends Element>(threshold = 0.1) {
  const ref = useRef<T>(null);
  const [inView, setInView] = useState(() => typeof IntersectionObserver === 'undefined');

  useEffect(() => {
    if (inView || !ref.current) return;
    const observer = new IntersectionObserver(([entry]) => {
      if (entry?.isIntersecting) setInView(true);
    }, { threshold });
    observer.observe(ref.current);
    return () => observer.disconnect();
  }, [inView, threshold]);

  return { ref, inView };
}
