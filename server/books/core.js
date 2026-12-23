/**
 * What every accounting action shares: who may act, where rows live, how a
 * reference is kept unique and how a journal entry is built.
 *
 * Layout. Everything a business owns sits under `businesses/{id}`:
 *   accounts/{code}, customers, suppliers, sales (items inside), purchases
 *   (items inside), expenses, payments, journal_entries (lines inside), …
 *   unique/{kind}_{hash}   one document per value that may exist once
 *   counters/journal       last journal sequence; every posting writes it, so
 *                          two postings in one business can never interleave
 *   counters/{kind}_{…}    last number issued for one automatic reference
 *
 * Firestore transactions must read before they write. Each action therefore has
 * a read half that returns a plan, and a write half that only writes.
 */

import { createHash, randomUUID } from 'node:crypto';
import { refuse } from './errors.js';
import { Decimal, centsOf, rupees } from './decimal.js';

export const METHODS = ['CASH', 'BANK', 'ESEWA', 'KHALTI'];
export const PAID_ROLES = ['plus', 'premium'];

export const newId = () => randomUUID();
export const nowIso = () => new Date().toISOString();

/* ------------------------------- arguments ------------------------------- */

export const text = (value) => (value === null || value === undefined ? '' : String(value)).trim();

/** A client id becomes part of a document path, so its shape is checked first. */
export function docId(value, message = 'That record could not be found') {
  if (typeof value !== 'string' || !/^[A-Za-z0-9-]{1,64}$/.test(value)) refuse(message);
  return value;
}

export function optionalDate(value) {
  if (value === null || value === undefined || value === '') return null;
  const parsed = /^\d{4}-\d{2}-\d{2}$/.test(String(value)) ? new Date(`${value}T00:00:00Z`) : null;
  if (!parsed || Number.isNaN(parsed.getTime()) || parsed.toISOString().slice(0, 10) !== value) {
    refuse('Enter a valid date', '22007');
  }
  return value;
}

export function today(timezone = 'Asia/Kathmandu') {
  return new Intl.DateTimeFormat('en-CA', {
    timeZone: timezone, year: 'numeric', month: '2-digit', day: '2-digit',
  }).format(new Date());
}

export function wholeNumber(value, min, max, message) {
  const number = typeof value === 'number' ? value : Number(value ?? NaN);
  if (!Number.isInteger(number) || number < min || number > max) refuse(message);
  return number;
}

/** A stored money column: rounded to paisa, or null. */
export function money(value) {
  const parsed = Decimal.parse(value);
  return parsed === null ? null : rupees(parsed.cents());
}

/* --------------------------------- access -------------------------------- */

export const profileRef = (db, uid) => db.collection('profiles').doc(uid);
export const membershipRef = (db, businessId, uid) =>
  db.collection('business_memberships').doc(`${businessId}_${uid}`);
export const businessRef = (db, businessId) => db.collection('businesses').doc(businessId);

const WRITERS = ['OWNER', 'ACCOUNTANT'];

/** Read the caller's standing in one business. `reader` is a transaction or the database. */
export async function standing(reader, db, caller, businessId) {
  docId(businessId, 'Not a member of this business');
  const [profile, membership, business] = await reader.getAll(
    profileRef(db, caller.id), membershipRef(db, businessId, caller.id), businessRef(db, businessId),
  );
  const plan = profile.exists ? profile.get('role') : null;
  const role = membership.exists ? membership.get('role') : null;
  const paid = PAID_ROLES.includes(plan);
  return {
    plan,
    isMember: role !== null && business.exists,
    canWrite: paid && WRITERS.includes(role),
    isOwner: paid && role === 'OWNER',
    hasPremium: plan === 'premium' && WRITERS.includes(role),
    business: business.exists ? { id: business.id, ...business.data() } : null,
  };
}

/** Open a business for writing, or refuse in the words the app already shows. */
export async function openForWriting(tx, db, caller, businessId, { premium = false } = {}) {
  const access = await standing(tx, db, caller, businessId);
  if (premium && access.plan !== 'premium') refuse('Premium is required', '42501');
  if (!access.isMember) refuse('Not a member of this business', '42501');
  if (!access.canWrite) refuse('Insufficient privileges: write access required', '42501');
  const ref = businessRef(db, businessId);
  return { tx, db, uid: caller.id, business: access.business, ref, col: (name) => ref.collection(name) };
}

/* ------------------------------- uniqueness ------------------------------ */

const uniqueRef = (ctx, kind, value) => ctx.col('unique')
  .doc(`${kind}_${createHash('sha256').update(value).digest('hex')}`);

/** Who holds a value that may exist only once, and how to take it. */
export async function lookupUnique(ctx, kind, value) {
  const ref = uniqueRef(ctx, kind, value);
  const snap = await ctx.tx.get(ref);
  return {
    holder: snap.exists ? snap.get('ref_id') : null,
    take: (refId) => ctx.tx.create(ref, { kind, value, ref_id: refId }),
  };
}

const AUTO_PREFIX = /^((?:INV|PO|EXP|RCP|PAY)-\d{8}-)(\d{1,9})$/;

/**
 * Settle the reference of a new document: the one the person typed, or the next
 * number for that day. A typed reference that looks like an automatic one moves
 * the counter too, so the next automatic number can never collide with it.
 */
export async function reserveReference(ctx, kind, { requested, prefix, taken }) {
  const counters = ctx.col('counters');
  let value = requested;
  let counterRef = null;
  let number = 0;
  if (value) {
    const auto = AUTO_PREFIX.exec(value);
    if (auto) {
      counterRef = counters.doc(`${kind}_${auto[1]}`);
      const snap = await ctx.tx.get(counterRef);
      number = Math.max(Number(auto[2]), snap.exists ? snap.get('value') : 0);
    }
  } else {
    counterRef = counters.doc(`${kind}_${prefix}`);
    const snap = await ctx.tx.get(counterRef);
    number = (snap.exists ? snap.get('value') : 0) + 1;
    value = prefix + String(number).padStart(3, '0');
  }
  const claim = await lookupUnique(ctx, kind, value);
  if (claim.holder) refuse(taken(value), '23505');
  return {
    value,
    take: (refId) => {
      claim.take(refId);
      if (counterRef) ctx.tx.set(counterRef, { value: number });
    },
  };
}

export const dayPrefix = (kind, date) => `${kind}-${date.replaceAll('-', '')}-`;

/** The customer or supplier a document names: found by id, by name, or created. */
export async function resolveParty(ctx, collection, label, idValue, nameValue) {
  const name = text(nameValue);
  if (idValue !== null && idValue !== undefined) {
    const missing = `${label} does not belong to this business or does not exist`;
    const snap = await ctx.tx.get(ctx.col(collection).doc(docId(idValue, missing)));
    if (!snap.exists) refuse(missing);
    return { id: snap.id, name: name || snap.get('name'), save: () => {} };
  }
  if (!name) refuse(`${label} is required`);
  const claim = await lookupUnique(ctx, collection, name.toLowerCase());
  if (claim.holder) return { id: claim.holder, name, save: () => {} };
  const id = newId();
  return {
    id,
    name,
    save: () => {
      claim.take(id);
      ctx.tx.create(ctx.col(collection).doc(id), {
        business_id: ctx.business.id, name, phone: null, email: null,
        pan_number: null, address: null, created_at: nowIso(),
      });
    },
  };
}

/* -------------------------------- accounts ------------------------------- */

/** Read accounts by code. The code is the document id, so one is never duplicated. */
export async function readAccounts(ctx, codes) {
  const wanted = [...new Set(codes)];
  const snaps = await ctx.tx.getAll(...wanted.map((code) => ctx.col('accounts').doc(code)));
  return new Map(snaps.filter((s) => s.exists).map((s) => [s.id, { id: s.id, ...s.data() }]));
}

export function requireAccount(accounts, code, message) {
  return accounts.get(code) ?? refuse(message ?? `Account ${code} is missing from chart of accounts`);
}

const WALLET_CODES = { ESEWA: '1040', KHALTI: '1050' };
export const SETTLE_CODES = ['1010', '1020', '1040', '1050'];

/** The money account behind a payment method; a wallet not in use falls back to the bank. */
export function settlementAccount(accounts, method) {
  let code = method === 'CASH' ? '1010' : '1020';
  const wallet = WALLET_CODES[method];
  if (wallet && accounts.get(wallet)?.is_active) code = wallet;
  return requireAccount(accounts, code, `Settlement account ${code} is missing from chart of accounts`);
}

/* --------------------------------- ledger -------------------------------- */

export const debit = (account, cents) => ({ account, debit: cents, credit: 0 });
export const credit = (account, cents) => ({ account, debit: 0, credit: cents });

/**
 * Take the business's posting lock and return a function that writes entries.
 *
 * Reading the journal counter inside the transaction holds it until commit, so
 * a second posting waits and then sees the first one's rows.
 */
export async function openJournal(ctx) {
  const ref = ctx.col('counters').doc('journal');
  const snap = await ctx.tx.get(ref);
  let sequence = snap.exists ? snap.get('value') : 0;

  return function writeEntry({ id = newId(), date, description, reference, sourceType, sourceId, reverses = null, lines }) {
    let debits = 0;
    let credits = 0;
    for (const line of lines) {
      if ((line.debit > 0) === (line.credit > 0)) {
        refuse('Every journal line needs a debit or a credit', '23514');
      }
      debits += line.debit;
      credits += line.credit;
    }
    if (lines.length < 2 || debits !== credits) refuse('Journal entry is not balanced', '23514');

    sequence += 1;
    const row = {
      business_id: ctx.business.id,
      transaction_date: date,
      sequence,
      description,
      reference,
      source_type: sourceType,
      source_id: sourceId,
      reverses_entry_id: reverses,
      reversed_by_entry_id: null,
      created_by: ctx.uid,
      created_at: nowIso(),
      account_ids: [...new Set(lines.map((line) => line.account.id))],
      lines: lines.map((line, index) => ({
        id: newId(),
        line_no: line.line_no ?? index + 1,
        account_id: line.account.id,
        account_name: line.account.name,
        account_type: line.account.type,
        debit: rupees(line.debit),
        credit: rupees(line.credit),
      })),
    };
    ctx.tx.create(ctx.col('journal_entries').doc(id), row);
    ctx.tx.set(ref, { value: sequence });
    return { id, ...row };
  };
}

/** The same lines with sides swapped, dated today, pointing back at the original. */
export function reversalOf(original, date) {
  return {
    date,
    description: `Reversal of ${original.reference}`,
    reference: `REV-${original.reference}`,
    sourceType: 'REVERSAL',
    sourceId: original.source_id,
    reverses: original.id,
    lines: original.lines.map((line) => ({
      line_no: line.line_no,
      account: { id: line.account_id, name: line.account_name, type: line.account_type },
      debit: centsOf(line.credit),
      credit: centsOf(line.debit),
    })),
  };
}

/* ------------------------------- row shapes ------------------------------ */

export const rowOf = (snap) => ({ id: snap.id, ...snap.data() });

export function entryRow({ lines: _lines, account_ids: _accounts, ...row }) {
  return row;
}

export const lineRows = (entry) => entry.lines.map((line) => ({
  ...line, business_id: entry.business_id, journal_entry_id: entry.id,
}));

/** A document without the items stored inside it. */
export function documentRow({ items: _items, ...row }) {
  return row;
}

export const itemRows = (document, parentKey) => document.items.map((item) => ({
  ...item, business_id: document.business_id, [parentKey]: document.id,
}));

