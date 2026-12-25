import React from 'react';
import { PRIMARY } from './PublicPage';

const LoadFailed: React.FC = () => (
  <div role="alert" className="flex min-h-[60vh] flex-col items-center justify-center px-5 py-16 text-center">
    <h1 className="text-2xl font-bold tracking-[-0.02em] text-slate-950">This page did not load</h1>
    <p className="mt-3 max-w-md text-[15px] leading-relaxed text-slate-600">
      Check your internet connection, then load the page again. Records you already saved are safe.
    </p>
    <button type="button" onClick={() => window.location.reload()} className={`${PRIMARY} mt-7`}>Load again</button>
  </div>
);

/** Without one of these, React answers any error by emptying the whole page. */
export class ErrorBoundary extends React.Component<
  { children: React.ReactNode; fallback?: React.ReactNode },
  { failed: boolean }
> {
  state = { failed: false };

  static getDerivedStateFromError() { return { failed: true }; }

  componentDidCatch(error: unknown) { console.error('[page]', error); }

  render() {
    if (!this.state.failed) return this.props.children;
    return this.props.fallback === undefined ? <LoadFailed /> : this.props.fallback;
  }
}
