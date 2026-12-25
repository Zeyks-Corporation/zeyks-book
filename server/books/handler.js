/**
 * POST /api/db — the only door to the books.
 *
 * Body: { ops: [...] }. Either any number of reads, answered together, or one
 * write. The caller is whoever the Firebase ID token says; nothing in the body
 * can name a user. Refusals a person should read come back per operation as
 * { error: { message, code } }; faults are logged here and masked.
 */

import { adminAuth, firebaseConfigured, firestore, verifyIdentity } from '../firebaseAdmin.js';
import { AUTH_MESSAGES, parseBearer } from '../auth.js';
import { BookError, refuse } from './errors.js';
import { claimProfile, createBusiness, setTrackInventory, setUserRole } from './business.js';
import { postExpense, postPayment, postPurchase, postSale, voidDocument, voidPayment } from './posting.js';
import {
  archiveItem, createItem, finalizeReconciliation, generateRecurring, postDepreciation,
  recordAdjustment, updateItem,
} from './premium.js';
import { insertRow, runReads, updateRow } from './tables.js';
import { readVisits } from '../visits.js';
import { allowCall } from '../limiter.js';
import { mark } from '../requestLog.js';

const MAX_OPS = 40;

const ACTIONS = {
  claim_profile: claimProfile,
  create_business: createBusiness,
  set_user_role: setUserRole,
  post_sale: postSale,
  post_purchase: postPurchase,
  post_expense: postExpense,
  post_payment: postPayment,
  void_document: voidDocument,
  void_payment: voidPayment,
  create_inventory_item: createItem,
  update_inventory_item: updateItem,
  archive_inventory_item: archiveItem,
  record_inventory_adjustment: recordAdjustment,
  set_business_track_inventory: setTrackInventory,
  finalize_bank_reconciliation: finalizeReconciliation,
  generate_recurring_invoice: generateRecurring,
  post_fixed_asset_depreciation: postDepreciation,
};

function answerError(error) {
  if (error instanceof BookError) return { error: { message: error.message, code: error.code } };
  console.error('[books]', error?.code ?? '', error?.message ?? error);
  return { error: { message: 'The books could not be reached. Please try again.', code: 'UNAVAILABLE' } };
}

async function runWrite(db, caller, op) {
  if (op.kind === 'rpc') {
    // Ends every device's session: refresh tokens stop working at once, and an
    // ID token already issued runs out within the hour.
    if (op.name === 'sign_out_everywhere') {
      await adminAuth().revokeRefreshTokens(caller.id);
      return null;
    }
    const args = op.args && typeof op.args === 'object' ? op.args : {};
    // Asks another service for provider names, so it cannot sit in a transaction.
    if (op.name === 'read_visits') return readVisits(db, caller, args);
    const action = Object.hasOwn(ACTIONS, op.name) ? ACTIONS[op.name] : refuse('Unknown action');
    return db.runTransaction((tx) => action(tx, db, caller, args));
  }
  if (op.kind === 'insert') return db.runTransaction((tx) => insertRow(tx, db, caller, op));
  if (op.kind === 'update') return db.runTransaction((tx) => updateRow(tx, db, caller, op));
  return refuse('Unknown operation');
}

/** Work out the answer; the callers below only differ in how they send it. */
export async function answerBooks(authorization, body, req) {
  const started = performance.now();
  if (!firebaseConfigured()) {
    return { status: 503, body: { error: 'The books are not connected yet. Please try again later.' } };
  }
  const bearer = parseBearer(authorization);
  if (!bearer.ok) return { status: 401, body: { error: AUTH_MESSAGES.INVALID } };
  let caller;
  try {
    caller = await verifyIdentity(bearer.token);
  } catch (error) {
    // A bad key or a missing project is our fault, not an expired session.
    const code = String(error?.code ?? '');
    if (!code.startsWith('auth/') || code === 'auth/internal-error') {
      console.error('[books] token check failed:', error?.message ?? error);
      return { status: 503, body: { error: 'Sign-in could not be checked. Please try again.' } };
    }
    return { status: 401, body: { error: AUTH_MESSAGES.INVALID } };
  }

  mark(req, 'signInMs', Math.round(performance.now() - started));
  if (!allowCall(caller.id)) return { status: 429, body: { error: 'Too many requests. Wait a minute and try again.' } };

  const ops = body?.ops;
  if (!Array.isArray(ops) || ops.length === 0 || ops.length > MAX_OPS || ops.some((op) => !op || typeof op !== 'object')) {
    return { status: 400, body: { error: 'Malformed request.' } };
  }
  mark(req, 'asked', ops.map((op) => (op.kind === 'rpc' ? (Object.hasOwn(ACTIONS, op.name) ? op.name : 'other') : `${op.kind} ${String(op.table).slice(0, 40)}`)));
  const db = firestore();
  if (ops.every((op) => op.kind === 'select')) {
    const results = await runReads(db, caller, ops);
    return { status: 200, body: { results: results.map((r) => (r.failure ? answerError(r.failure) : r)) } };
  }
  if (ops.length !== 1) return { status: 400, body: { error: 'Send one write at a time.' } };
  try {
    return { status: 200, body: { results: [{ data: await runWrite(db, caller, ops[0]) ?? null }] } };
  } catch (error) {
    return { status: 200, body: { results: [answerError(error)] } };
  }
}

export async function booksHandler(req, res) {
  let answer;
  try {
    answer = await answerBooks(req.headers.authorization, req.body, req);
  } catch (error) {
    console.error('[books]', error?.message ?? error);
    answer = { status: 503, body: { error: 'The books could not be reached. Please try again.' } };
  }
  const faults = answer.body.results?.filter((result) => result.error?.code === 'UNAVAILABLE').length ?? 0;
  if (faults > 0 && req.trace) { req.trace.failed = true; mark(req, 'faults', faults); }
  res.setHeader('Cache-Control', 'no-store');
  return res.status(answer.status).json(answer.body);
}
