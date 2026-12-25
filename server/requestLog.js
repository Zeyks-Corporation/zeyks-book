/**
 * One line of JSON for every API request, so a slow or failed one can be found
 * by searching. The id also goes back to the browser as `X-Request-Id`.
 *
 * Never a name, an email, an address, a token or an amount: only what was asked
 * for, how it went and how long it took.
 */

import { randomUUID } from 'node:crypto';

export async function logged(req, res, route, handle) {
  const started = performance.now();
  const trace = { id: randomUUID().slice(0, 8), marks: {} };
  req.trace = trace;
  res.setHeader('X-Request-Id', trace.id);
  try {
    return await handle();
  } finally {
    const status = res.statusCode;
    const failed = trace.failed === true || status >= 500;
    const line = JSON.stringify({
      level: failed ? 'error' : status >= 400 ? 'warn' : 'info',
      request: trace.id, route, status, ms: Math.round(performance.now() - started),
      ...trace.marks,
    });
    if (failed) console.error(line);
    else console.log(line);
  }
}

/** Note a fact about this request for its line. Does nothing outside `logged`. */
export function mark(req, name, value) {
  if (req?.trace) req.trace.marks[name] = value;
}
