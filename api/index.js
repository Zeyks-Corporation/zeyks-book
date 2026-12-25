/**
 * Vercel Serverless Function entry point for Zeyks Book.
 *
 * Only what the browser cannot do by itself lives here: read and write the
 * books in Firestore, send the public contact email (the API key must stay
 * server-side) and, when a Node API host is wired up, hand payment routes to the
 * Express app.
 *
 * The browser signs in with Firebase Auth and sends its ID token; it has no
 * direct database access at all (`firestore.rules` refuses every client).
 *
 * The contact rules — bounds, escaping, header flattening — are imported from
 * `server/resend.js` so this function and the Express server cannot drift apart.
 */

const MAX_BODY_BYTES = 64 * 1024;

async function parseBody(req) {
  if (req.body !== undefined && req.body !== null) {
    if (typeof req.body === 'object') return req.body;
    if (typeof req.body === 'string') {
      try { return JSON.parse(req.body); } catch { return {}; }
    }
  }
  return new Promise((resolve) => {
    let done = false;
    const timer = setTimeout(() => {
      if (!done) {
        done = true;
        resolve({});
      }
    }, 500);

    let data = '';
    req.on('data', (chunk) => {
      data += chunk;
      // A public endpoint must not build an unbounded string from a request.
      if (data.length > MAX_BODY_BYTES && !done) {
        done = true;
        clearTimeout(timer);
        resolve({ __tooLarge: true });
      }
    });
    req.on('end', () => {
      if (!done) {
        done = true;
        clearTimeout(timer);
        try { resolve(JSON.parse(data || '{}')); } catch { resolve({}); }
      }
    });
    req.on('error', () => {
      if (!done) {
        done = true;
        clearTimeout(timer);
        resolve({});
      }
    });
  });
}

function sendJson(res, status, data) {
  if (typeof res.status === 'function' && typeof res.json === 'function') {
    return res.status(status).json(data);
  }
  res.statusCode = status;
  res.setHeader('Content-Type', 'application/json');
  return res.end(JSON.stringify(data));
}

/**
 * Send one email through Resend's REST API.
 *
 * Plain fetch rather than the SDK: this file stays loadable without any
 * dependency tracing, which is what keeps cold starts from failing.
 */
async function sendViaResend(payload) {
  const key = process.env.RESEND_API_KEY;
  if (!key || !key.trim()) {
    console.log('[resend] Simulation: no API key configured, submission logged only.');
    return { success: true, simulated: true };
  }

  const response = await fetch('https://api.resend.com/emails', {
    method: 'POST',
    headers: {
      Authorization: `Bearer ${key.trim()}`,
      'Content-Type': 'application/json',
    },
    body: JSON.stringify(payload),
    signal: AbortSignal.timeout(10_000),
  });

  const body = await response.json().catch(() => ({}));
  if (!response.ok) {
    throw new Error(body?.message || body?.error || `Resend replied ${response.status}`);
  }
  return { success: true, data: body };
}

/** The route's own name for the log; the path a stranger sends is never copied into it. */
const routeOf = (url = '') => ['db', 'visit', 'contact', 'resend/status', 'payments']
  .find((name) => url.split('?')[0].replace(/^\/api/u, '').startsWith(`/${name}`)) ?? 'other';

export default async function handler(req, res) {
  const { logged } = await import('../server/requestLog.js');
  return logged(req, res, routeOf(req.url), () => route(req, res));
}

async function route(req, res) {
  try {
    let rawUrl = req.url || '/';
    let url = rawUrl;
    if (!url.startsWith('/api')) {
      url = '/api' + (url.startsWith('/') ? url : '/' + url);
    }
    const cleanPath = url.split('?')[0];

    const candidatePaths = [
      cleanPath,
      rawUrl.split('?')[0],
      req.headers?.['x-matched-path'] || '',
      req.headers?.['x-forwarded-uri'] ? req.headers['x-forwarded-uri'].split('?')[0] : '',
    ].filter(Boolean);

    // Exact or prefixed, against the path and against its `/api`-less form: a
    // rewrite can hand this handler any of those shapes.
    const matchesPath = (route) => candidatePaths.some((p) =>
      p === route || p.startsWith(route + '/')
      || p.endsWith(route) || p.endsWith(route + '/')
      || p.endsWith('/api' + route) || p.endsWith('/api' + route + '/'));

    // 0. CORS preflight
    if (req.method === 'OPTIONS') {
      res.statusCode = 204;
      res.setHeader('Access-Control-Allow-Origin', '*');
      res.setHeader('Access-Control-Allow-Methods', 'GET, POST, OPTIONS');
      res.setHeader('Access-Control-Allow-Headers', 'Content-Type, Authorization');
      return res.end();
    }

    // 1. Resend status — the contact form asks before offering itself.
    if (req.method === 'GET' && (matchesPath('/api/resend/status') || matchesPath('/resend/status'))) {
      return sendJson(res, 200, { configured: Boolean(process.env.RESEND_API_KEY) });
    }

    // 2. Contact form
    if (req.method === 'POST' && (matchesPath('/api/contact') || matchesPath('/contact'))) {
      let allowed;
      try {
        const { allowContactRequest } = await import('./rateLimit.js');
        allowed = await allowContactRequest(req);
      } catch {
        console.error('[contact] shared rate limiter unavailable.');
        return sendJson(res, 503, { error: 'Contact service is temporarily unavailable.' });
      }
      if (!allowed) {
        res.setHeader('Retry-After', '60');
        return sendJson(res, 429, { error: 'Too many contact requests. Please try again in a minute.' });
      }

      const payload = await parseBody(req);
      if (payload.__tooLarge) {
        return sendJson(res, 413, { error: 'That message is too large.' });
      }

      const { validateContactSubmission, buildContactPayload } = await import('../server/resend.js');
      const checked = validateContactSubmission(payload);
      if (!checked.ok) {
        return sendJson(res, 400, { error: checked.error });
      }

      try {
        return sendJson(res, 200, await sendViaResend(buildContactPayload(checked.values)));
      } catch (e) {
        console.error('[contact] send failed:', e?.message ?? e);
        return sendJson(res, 502, { error: 'Failed to send message via Resend.' });
      }
    }

    // 3. The books. The token is verified before anything is read.
    if (req.method === 'POST' && (matchesPath('/api/db') || matchesPath('/db'))) {
      const { booksHandler } = await import('../server/books/handler.js');
      req.body = await parseBody(req);
      return booksHandler(req, res);
    }

    // 4. One page opened. Answers 204 whatever happens.
    if (req.method === 'POST' && matchesPath('/api/visit')) {
      const { visitHandler } = await import('../server/visits.js');
      req.body = await parseBody(req);
      return visitHandler(req, res);
    }

    // 5. Payment routes belong to the Express app, which needs a Node host.
    if (matchesPath('/api/payments') || matchesPath('/payments')) {
      req.url = url;
      try {
        const mod = await import('../server/index.js');
        return mod.default(req, res);
      } catch (importErr) {
        console.error('[Server Import Error]:', importErr);
        return sendJson(res, 503, {
          error: 'Online collection runs on the Node API server, which is not part of this deployment.',
        });
      }
    }

    return sendJson(res, 404, { error: 'API route not found.' });
  } catch (err) {
    console.error('[API Handler Error]:', err);
    return sendJson(res, 500, { error: 'Something went wrong. Please try again.' });
  }
}
