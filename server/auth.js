/** Firebase session checks and payment authorization. */

import { firebaseConfigured, firestore, verifyIdentity } from './firebaseAdmin.js';

export const authConfigured = () => firebaseConfigured();

export const AUTH_MESSAGES = {
  UNCONFIGURED: 'The payment API cannot verify sessions yet. Configure its Firebase service account.',
  MISSING: 'Sign in to use payments.',
  MALFORMED: 'Sign in to use payments.',
  INVALID: 'Your session has expired or is not valid for this request. Sign in again.',
};

const MAX_TOKEN_LENGTH = 4096;
const UUID_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const denied = (status, error) => ({ ok: false, status, error });

export function parseBearer(header) {
  if (typeof header !== 'string' || header.trim() === '') return { ok: false, reason: 'MISSING' };
  const match = /^Bearer[ \t]+([A-Za-z0-9\-._~+/]+=*)$/i.exec(header.trim());
  if (!match || match[1].length > MAX_TOKEN_LENGTH) return { ok: false, reason: 'MALFORMED' };
  return { ok: true, token: match[1] };
}

export function isUuid(value) {
  return typeof value === 'string' && UUID_RE.test(value);
}

export function isMoney(value) {
  return typeof value === 'number' && Number.isFinite(value)
    && value > 0 && value <= 100_000_000 && Number(value.toFixed(2)) === value;
}

export function rejectUnauthenticated(res, reason) {
  return res.status(401).json({ error: AUTH_MESSAGES[reason] ?? AUTH_MESSAGES.INVALID });
}

export async function requireCaller(req, res, next) {
  if (!authConfigured()) return res.status(503).json({ error: AUTH_MESSAGES.UNCONFIGURED });
  const parsed = parseBearer(req.headers.authorization);
  if (!parsed.ok) return rejectUnauthenticated(res, parsed.reason);
  try {
    req.caller = { ...await verifyIdentity(parsed.token), token: parsed.token };
    return next();
  } catch {
    return rejectUnauthenticated(res, 'INVALID');
  }
}

/** The businesses this caller may write to: owner or accountant, on a paid plan. */
async function writableBusinesses(caller) {
  const db = firestore();
  const [profile, memberships] = await Promise.all([
    db.collection('profiles').doc(caller.id).get(),
    db.collection('business_memberships').where('user_id', '==', caller.id).get(),
  ]);
  if (!profile.exists || !['plus', 'premium'].includes(profile.get('role'))) return [];
  return memberships.docs
    .filter((row) => ['OWNER', 'ACCOUNTANT'].includes(row.get('role')))
    .map((row) => db.collection('businesses').doc(row.get('business_id')));
}

/** Read a single invoice, only from a business this caller may write to. */
export async function findInvoice(caller, saleId) {
  try {
    for (const business of await writableBusinesses(caller)) {
      const sale = await business.collection('sales').doc(saleId).get();
      if (sale.exists) {
        const { business_id, status, total_amount, invoice_number, customer_name } = sale.data();
        return { id: sale.id, business_id, status, total_amount, invoice_number, customer_name };
      }
    }
    return null;
  } catch (error) {
    throw new Error(`Invoice lookup failed: ${error instanceof Error ? error.message : String(error)}`);
  }
}

/** Read one gateway reference, only from a business this caller may write to. */
export async function findCollection(caller, provider, gatewayRef) {
  try {
    for (const business of await writableBusinesses(caller)) {
      const found = await business.collection('gateway_transactions').where('gateway_ref', '==', gatewayRef).get();
      const match = found.docs.find((row) => row.get('provider') === provider);
      if (match) return { id: match.id, ...match.data() };
    }
    return null;
  } catch (error) {
    throw new Error(`Collection lookup failed: ${error instanceof Error ? error.message : String(error)}`);
  }
}

export function decideInvoiceAccess({ found, status, canWrite, signedTotal, invoiceTotal }) {
  if (!found) return denied(404, 'That invoice could not be found.');
  if (status !== 'POSTED') return denied(409, 'That invoice is void. Only a posted invoice can be collected against.');
  if (!canWrite) return denied(404, 'That invoice could not be found.');
  if (signedTotal > invoiceTotal + 0.005) {
    return denied(422, `That is more than the invoice is for (${invoiceTotal.toFixed(2)}).`);
  }
  return { ok: true };
}

export function decideCollectionAccess({ found, canWrite }) {
  if (!found || !canWrite) return denied(404, 'That payment reference could not be found.');
  return { ok: true };
}

const MAX_REF_LENGTH = 128;
function usableRef(value) {
  if (typeof value !== 'string') return null;
  const ref = value.trim();
  return ref && ref.length <= MAX_REF_LENGTH && !/[\u0000-\u001f\u007f]/.test(ref) ? ref : null;
}

export function claimedRefs({ data, transactionUuid } = {}) {
  const refs = [];
  const push = (value) => {
    const ref = usableRef(value);
    if (ref && !refs.includes(ref)) refs.push(ref);
  };
  if (data) {
    try { push(JSON.parse(Buffer.from(String(data), 'base64').toString('utf8'))?.transaction_uuid); }
    catch { /* Invalid provider return data is ignored. */ }
  }
  push(transactionUuid);
  return refs;
}

export async function authorizeInvoice(caller, { saleId, signedTotal }) {
  if (!isUuid(saleId)) return denied(400, 'An invoice is required to start a payment.');
  if (!isMoney(signedTotal)) return denied(400, 'Amount must be greater than zero.');
  const invoice = await findInvoice(caller, saleId);
  const decision = decideInvoiceAccess({
    found: Boolean(invoice), status: invoice?.status, canWrite: Boolean(invoice), signedTotal,
    invoiceTotal: Number(invoice?.total_amount ?? 0),
  });
  if (!decision.ok) return decision;
  return { ok: true, invoice };
}

export async function authorizeReference(caller, provider, gatewayRef) {
  const collection = await findCollection(caller, provider, gatewayRef);
  const decision = decideCollectionAccess({ found: Boolean(collection), canWrite: Boolean(collection) });
  if (!decision.ok) return decision;
  return { ok: true, collection };
}

export async function authorizeReferences(caller, provider, refs) {
  for (const ref of refs) {
    const decision = await authorizeReference(caller, provider, ref);
    if (!decision.ok) return decision;
  }
  return { ok: true };
}

export function warnIfUnconfigured() {
  if (!authConfigured()) console.warn('[payments] FIREBASE_SERVICE_ACCOUNT is not configured.');
}
