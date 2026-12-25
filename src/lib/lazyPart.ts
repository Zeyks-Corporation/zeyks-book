import { lazy } from 'react';
import type { ComponentType } from 'react';

const RELOADED_AT = 'zeyks-reloaded-at';
const RETRY_MS = 800;
const RELOAD_AGAIN_MS = 60_000;

/** Reload once for a missing file, but never in a circle. Says whether it is doing so. */
function reloadOnce(): boolean {
  // Offline, a reload could only make things worse.
  if (navigator.onLine === false) return false;
  try {
    if (Date.now() - Number(sessionStorage.getItem(RELOADED_AT) ?? 0) < RELOAD_AGAIN_MS) return false;
    sessionStorage.setItem(RELOADED_AT, String(Date.now()));
  } catch {
    return false;
  }
  window.location.reload();
  return true;
}

/**
 * `React.lazy` for a screen that is downloaded when it is opened.
 *
 * Two things make that download fail: the connection drops for a moment, or a
 * new version went live and the file this page knows about is gone. So it asks
 * once more, and then loads the page again to get the new version. If neither
 * helps, the nearest ErrorBoundary says so.
 */
export function lazyPart<P>(load: () => Promise<ComponentType<P>>) {
  return lazy(async () => {
    try {
      return { default: await load() };
    } catch {
      await new Promise((resolve) => setTimeout(resolve, RETRY_MS));
    }
    try {
      return { default: await load() };
    } catch (error) {
      if (reloadOnce()) return new Promise<never>(() => { /* The page is on its way out. */ });
      throw error;
    }
  });
}
