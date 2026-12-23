import type { Route } from './routes';

/** The page name counted for a route, or null for screens that are not counted. */
export function visitPage(route: Route, path: string): string | null {
  if (route.kind === 'king' || route.kind === 'not-found') return null;
  // Which section of their own books somebody opens is nobody's business.
  return route.kind === 'app' ? '/app' : path;
}

let last: string | null = null;

/** Tell the server a page was opened. Never awaited and never reported. */
export function countVisit(page: string): void {
  if (page === last) return;
  last = page;
  void fetch('/api/visit', {
    method: 'POST', keepalive: true,
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ page }),
  }).catch(() => { /* Offline: there is nothing to count. */ });
}
