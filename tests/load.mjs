#!/usr/bin/env node
/**
 * A small load test: do pages stay quick when several people come at once?
 *
 *   npm run test:load                        the live site
 *   npm run test:load http://localhost:4000  another address
 *
 * It only reads, never signs in, and stops at a few hundred requests, so it
 * neither writes to the books nor troubles the server.
 */

const base = (process.argv[2] ?? 'https://www.zeyksbook.app').replace(/\/$/u, '');
const LIMIT_MS = 1_500;
let failed = false;

async function load(name, path, { total = 60, together = 10, expected = 200, ...options } = {}) {
  const times = [];
  const wrong = {};
  let sent = 0;
  await Promise.all(Array.from({ length: together }, async () => {
    while (sent < total) {
      sent += 1;
      const started = performance.now();
      let answer;
      try {
        const response = await fetch(base + path, { signal: AbortSignal.timeout(15_000), ...options });
        await response.arrayBuffer();
        answer = response.status;
      } catch (error) {
        answer = error.name;
      }
      if (answer !== expected) wrong[answer] = (wrong[answer] ?? 0) + 1;
      times.push(performance.now() - started);
    }
  }));
  times.sort((a, b) => a - b);
  const at = (share) => Math.round(times[Math.min(times.length - 1, Math.floor(times.length * share))]);
  const ok = Object.keys(wrong).length === 0 && at(0.95) <= LIMIT_MS;
  if (!ok) failed = true;
  console.log(`${ok ? 'ok  ' : 'FAIL'}  ${name}: half under ${at(0.5)} ms, 95% under ${at(0.95)} ms, slowest ${at(1)} ms`
    + (Object.keys(wrong).length ? `, wrong answers ${JSON.stringify(wrong)}` : ''));
}

await load('home page', '/', { total: 120 });
await load('demo page', '/demo');
await load('contact status', '/api/resend/status', { together: 6 });
await load('books without a sign-in', '/api/db', {
  total: 40, together: 4, expected: 401, method: 'POST', headers: { 'Content-Type': 'application/json' }, body: '{}',
});
process.exit(failed ? 1 : 0);
