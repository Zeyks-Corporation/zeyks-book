/**
 * How often one signed-in person may call the books, per server instance.
 *
 * Opening the books takes a handful of calls, so nobody reaches this by hand;
 * a script stuck in a loop does.
 */

const WINDOW_MS = 60_000;
const MAX_CALLS = 300;
const MAX_PEOPLE = 5_000;
const calls = new Map();

export function allowCall(who, now = Date.now()) {
  let entry = calls.get(who);
  if (!entry || now - entry.since >= WINDOW_MS) {
    if (calls.size >= MAX_PEOPLE) {
      for (const [key, { since }] of calls) if (now - since >= WINDOW_MS) calls.delete(key);
    }
    entry = { since: now, count: 0 };
    calls.set(who, entry);
  }
  entry.count += 1;
  return entry.count <= MAX_CALLS;
}
