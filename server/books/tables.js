/**
 * Reads, and the few plain row writes, behind the app's table calls.
 *
 * A table name, a column and an operation are only honoured when listed here.
 * Every business table must be asked for by business, and the caller's standing
 * in that business decides whether it answers.
 */

import { FieldPath } from 'firebase-admin/firestore';
import { refuse } from './errors.js';
import { Decimal, centsOf } from './decimal.js';
import {
  businessRef, docId, documentRow, entryRow, itemRows, lineRows, money, newId, nowIso, optionalDate,
  profileRef, readAccounts, rowOf, standing, text, wholeNumber,
} from './core.js';
import { SETTINGS } from './business.js';
import { accountEntries, movementOf, stockRow } from './premium.js';

const plain = (row) => [row];
const PAGE = 300;
const MAX_BYTES = 3_000_000;

/** source collection → how one stored document becomes rows of the asked table. */
const TABLES = {
  accounts: { rows: plain },
  customers: { rows: plain },
  suppliers: { rows: plain },
  sales: { rows: (d) => [documentRow(d)] },
  sale_items: { source: 'sales', rows: (d) => itemRows(d, 'sale_id') },
  purchases: { rows: (d) => [documentRow(d)] },
  purchase_items: { source: 'purchases', rows: (d) => itemRows(d, 'purchase_id') },
  expenses: { rows: plain },
  payments: { rows: plain },
  gateway_transactions: { rows: plain },
  journal_entries: { rows: (d) => [entryRow(d)] },
  journal_lines: { source: 'journal_entries', rows: lineRows },
  inventory_items: { rows: (d) => [itemOnly(d)], access: 'premiumPlan' },
  inventory_stock_value: { source: 'inventory_items', rows: (d) => [stockRow(d)], access: 'premiumPlan' },
  inventory_movements: { rows: ({ sort_key: _key, ...row }) => [row], access: 'premiumPlan' },
  budgets: { rows: plain, access: 'premium' },
  bank_reconciliations: { rows: plain, access: 'premium' },
  bank_statement_lines: { rows: plain, access: 'premium' },
  recurring_invoice_templates: { rows: plain, access: 'premium' },
  recurring_invoice_runs: { rows: plain, access: 'premium' },
  document_attachments: { rows: plain, access: 'premium' },
  fixed_assets: { rows: plain, access: 'premium' },
  fixed_asset_depreciations: { rows: plain, access: 'premium' },
};

function itemOnly({ on_hand: _h, costed_quantity: _q, costed_value: _v, ...item }) {
  return item;
}

/* --------------------------------- reading ------------------------------- */

const OPERATORS = {
  eq: (a, b) => a === b,
  is: (a, b) => (a ?? null) === b,
  gte: (a, b) => a !== null && a !== undefined && a >= b,
  lte: (a, b) => a !== null && a !== undefined && a <= b,
};

function readFilters(raw) {
  if (!Array.isArray(raw)) return [];
  return raw.map((filter) => {
    const [column, operator, value] = Array.isArray(filter) ? filter : [];
    const scalar = value === null || ['string', 'number', 'boolean'].includes(typeof value);
    if (typeof column !== 'string' || !Object.hasOwn(OPERATORS, operator) || !scalar) refuse('Unsupported filter');
    return { column, operator, value };
  });
}

const equalTo = (filters, column) =>
  filters.find((f) => f.column === column && f.operator === 'eq')?.value;

const matches = (row, filters) =>
  filters.every((f) => OPERATORS[f.operator](row[f.column], f.value));

function project(row, columns) {
  if (!columns) return row;
  return Object.fromEntries(columns.map((name) => [name, row[name] ?? null]));
}

function allowed(access, needed) {
  if (!access.isMember) return false;
  if (needed === 'premium') return access.hasPremium;
  if (needed === 'premiumPlan') return access.plan === 'premium';
  return true;
}

async function attachmentContent(ref) {
  const parts = await ref.collection('parts').orderBy(FieldPath.documentId()).get();
  return parts.docs.map((part) => part.get('text')).join('');
}

/** Rows that belong to a person rather than to a business. */
async function readPersonal(db, caller, op, filters) {
  if (op.table === 'business_memberships') {
    const mine = await db.collection('business_memberships').where('user_id', '==', caller.id).get();
    return mine.docs.map((snap) => snap.data());
  }
  if (op.table === 'businesses') {
    const id = docId(equalTo(filters, 'id'), 'Name the business to read');
    const access = await standing(db, db, caller, id);
    return access.isMember ? [access.business] : [];
  }
  const own = await profileRef(db, caller.id).get();
  if (equalTo(filters, 'id') === caller.id || !own.exists || own.get('is_staff') !== true) {
    return own.exists ? [rowOf(own)] : [];
  }
  return (await db.collection('profiles').get()).docs.map(rowOf);
}

/**
 * Answer every read of one request.
 *
 * Tables stored in the same document (an invoice and its lines) share one read.
 * Collections are paged by document id; whatever does not fit in this answer
 * comes back with `next`, and the browser asks again from there.
 */
export async function runReads(db, caller, ops) {
  const results = new Array(ops.length);
  const standings = new Map();
  const groups = new Map();

  await Promise.all(ops.map(async (op, index) => {
    try {
      const filters = readFilters(op.filters);
      const columns = Array.isArray(op.columns) ? op.columns.map(String) : null;
      if (['business_memberships', 'businesses', 'profiles'].includes(op.table)) {
        const rows = await readPersonal(db, caller, op, filters);
        results[index] = { data: rows.filter((row) => matches(row, filters)).map((row) => project(row, columns)) };
        return;
      }
      const table = Object.hasOwn(TABLES, op.table) ? TABLES[op.table] : refuse('Unknown table');
      const businessId = docId(equalTo(filters, 'business_id'), 'Name the business to read');
      if (!standings.has(businessId)) standings.set(businessId, standing(db, db, caller, businessId));
      if (!allowed(await standings.get(businessId), table.access)) {
        results[index] = { data: [] };
        return;
      }

      const collection = businessRef(db, businessId).collection(table.source ?? op.table);
      const answer = (docs) => docs.flatMap((doc) => table.rows(doc))
        .filter((row) => matches(row, filters)).map((row) => project(row, columns));
      const id = equalTo(filters, 'id');
      if (id !== undefined && !table.source) {
        const snap = await collection.doc(docId(id)).get();
        const row = snap.exists ? rowOf(snap) : null;
        if (row && columns?.includes('content_base64')) row.content_base64 = await attachmentContent(snap.ref);
        results[index] = { data: row ? answer([row]) : [] };
        return;
      }
      if (op.table === 'inventory_movements' && !equalTo(filters, 'item_id') && Number.isInteger(op.limit)) {
        // "The latest N" is the one read that must not walk the whole collection.
        const from = filters.find((f) => f.column === 'movement_date' && f.operator === 'gte')?.value;
        const to = filters.find((f) => f.column === 'movement_date' && f.operator === 'lte')?.value;
        let query = collection.orderBy('sort_key', 'desc');
        if (to) query = query.startAt(`${to}|~`);
        if (from) query = query.endAt(String(from));
        const snap = await query.limit(Math.min(Math.max(op.limit, 1), 1000)).get();
        results[index] = { data: answer(snap.docs.map(rowOf)) };
        return;
      }

      const after = op.after === undefined || op.after === null ? null : docId(op.after);
      const key = `${collection.path}|${after ?? ''}`;
      if (!groups.has(key)) groups.set(key, { collection, after, done: false, members: [] });
      results[index] = { data: [], next: after };
      groups.get(key).members.push({ index, answer });
    } catch (error) {
      results[index] = { failure: error };
    }
  }));

  let bytes = 0;
  let pending = [...groups.values()];
  while (pending.length > 0 && bytes < MAX_BYTES) {
    const pages = await Promise.all(pending.map(({ collection, after }) => {
      let query = collection.orderBy(FieldPath.documentId()).limit(PAGE);
      if (after) query = query.startAfter(after);
      return query.get();
    }));
    pages.forEach((page, at) => {
      if (bytes >= MAX_BYTES) return; // Left for the next request, from the same place.
      const group = pending[at];
      const docs = page.docs.map(rowOf);
      group.done = docs.length < PAGE;
      if (docs.length > 0) group.after = docs[docs.length - 1].id;
      for (const { index, answer } of group.members) {
        const rows = answer(docs);
        bytes += JSON.stringify(rows).length;
        for (const row of rows) results[index].data.push(row);
        if (group.done) delete results[index].next;
        else results[index].next = group.after;
      }
    });
    pending = pending.filter((group) => !group.done);
  }
  // A page that was never started has no place to resume from; `start` says so.
  for (const group of pending) {
    for (const { index } of group.members) {
      if (!results[index].next) results[index].next = '';
    }
  }
  return results;
}

/* --------------------------------- writing ------------------------------- */

const required = (value, message) => text(value) || refuse(message, '23514');
const positive = (value, message) => {
  const parsed = Decimal.parse(value);
  return parsed?.isPositive() && parsed.cents() > 0 ? money(value) : refuse(message, '23514');
};
const notNegative = (value, message) => {
  const parsed = Decimal.parse(value ?? 0);
  return parsed.isNegative() ? refuse(message, '23514') : money(value ?? 0);
};
const date = (value) => optionalDate(value) ?? refuse('Date is required', '23502');

function period(row) {
  const start = date(row.period_start);
  const end = date(row.period_end);
  if (end < start) refuse('The period must end on or after the day it begins', '23514');
  return { period_start: start, period_end: end };
}

async function accountsFor(ctx, ids) {
  const missing = 'Choose an account from this business';
  const accounts = await readAccounts(ctx, ids.map((id) => docId(id, missing)));
  return ids.map((id) => accounts.get(id) ?? refuse(missing, '23503'));
}

const TYPES = ['ASSET', 'LIABILITY', 'EQUITY', 'REVENUE', 'EXPENSE'];
const RECORD_TYPES = ['BUSINESS', 'SALE', 'PURCHASE', 'EXPENSE', 'PAYMENT', 'FIXED_ASSET'];
const CADENCES = ['WEEKLY', 'MONTHLY', 'QUARTERLY', 'YEARLY'];
const PART = 700_000;

/** A statement line must sit in an open reconciliation, and a match must be true. */
async function checkStatementLine(ctx, row) {
  const missing = 'Reconciliation not found';
  const snap = await ctx.tx.get(ctx.col('bank_reconciliations').doc(docId(row.reconciliation_id, missing)));
  if (!snap.exists) refuse(missing);
  const reconciliation = rowOf(snap);
  if (reconciliation.status === 'RECONCILED') refuse('A completed reconciliation and its matches are immutable');
  if (row.transaction_date < reconciliation.period_start || row.transaction_date > reconciliation.period_end) {
    refuse('Statement line date is outside the reconciliation period');
  }
  if (!['UNMATCHED', 'MATCHED', 'IGNORED'].includes(row.match_status)
    || (row.match_status === 'MATCHED') !== Boolean(row.matched_journal_entry_id)) {
    refuse('A matched line needs a ledger entry, and only a matched line may name one', '23514');
  }
  if (row.match_status !== 'MATCHED') return;
  const wrong = 'Matched ledger entry must have the same account, date, and signed amount';
  const entrySnap = await ctx.tx.get(ctx.col('journal_entries').doc(docId(row.matched_journal_entry_id, wrong)));
  const entry = entrySnap.exists ? rowOf(entrySnap) : null;
  if (!entry?.account_ids.includes(reconciliation.account_id)
    || entry.transaction_date !== row.transaction_date
    || movementOf(entry, reconciliation.account_id) !== centsOf(row.amount)) refuse(wrong);
  const others = await ctx.tx.get(ctx.col('bank_statement_lines').where('reconciliation_id', '==', reconciliation.id));
  if (others.docs.some((d) => d.id !== row.id && d.get('matched_journal_entry_id') === entry.id)) {
    refuse('That ledger entry is already matched to another statement line', '23505');
  }
}

/** Per table: check the given row and return exactly what is stored. */
const INSERTS = {
  accounts: async (ctx, row) => {
    const code = text(row.code);
    if (!/^\d{4}$/.test(code)) refuse('Account code must be exactly 4 digits', '23514');
    if (!TYPES.includes(row.type)) refuse('Choose a valid account type', '23514');
    const name = required(row.name, 'Account name is required');
    if ((await ctx.tx.get(ctx.col('accounts').doc(code))).exists) {
      refuse(`Account code ${code} already exists in this business`, '23505');
    }
    return {
      id: code, code, name, type: row.type, description: text(row.description) || null,
      is_active: true, system_account: false, created_at: nowIso(),
    };
  },
  budgets: async (ctx, row) => {
    await accountsFor(ctx, [row.account_id]);
    return {
      name: required(row.name, 'Name is required'), account_id: row.account_id, ...period(row),
      budget_amount: notNegative(row.budget_amount, 'Budget amount cannot be negative'), archived_at: null,
    };
  },
  bank_reconciliations: async (ctx, row) => {
    const [account] = await accountsFor(ctx, [row.account_id]);
    if (account.type !== 'ASSET') refuse('Reconciliation account must be an Asset account');
    return {
      account_id: row.account_id, ...period(row),
      opening_balance: money(row.opening_balance) ?? refuse('Opening balance is required'),
      closing_balance: money(row.closing_balance) ?? refuse('Closing balance is required'),
      status: 'OPEN', reconciled_at: null,
    };
  },
  bank_statement_lines: async (ctx, row) => {
    const line = {
      reconciliation_id: row.reconciliation_id, transaction_date: date(row.transaction_date),
      description: required(row.description, 'Description is required'), reference: text(row.reference),
      amount: money(row.amount) || refuse('Amount cannot be zero', '23514'),
      match_status: 'UNMATCHED', matched_journal_entry_id: null,
    };
    await checkStatementLine(ctx, line);
    return line;
  },
  recurring_invoice_templates: async (_ctx, row) => {
    const quantity = Decimal.parse(row.quantity ?? 1);
    // Three decimals here, as the schedule form allows quantities like 1.125.
    const thousandths = quantity ? quantity.times(Decimal.parse(10)).cents() : 0;
    if (thousandths <= 0) refuse('Quantity must be positive', '23514');
    const price = notNegative(row.unit_price, 'Unit price cannot be negative');
    const discount = notNegative(row.discount, 'Discount cannot be negative');
    if (Decimal.parse(thousandths / 1000).times(Decimal.parse(price)).compare(Decimal.parse(discount)) <= 0) {
      refuse('Discount must be smaller than the invoice amount', '23514');
    }
    if (!CADENCES.includes(row.cadence)) refuse('Choose how often the invoice repeats', '23514');
    return {
      customer_name: required(row.customer_name, 'Customer is required'),
      description: required(row.description, 'Description is required'),
      quantity: thousandths / 1000, unit_price: price, discount,
      payment_terms_days: wholeNumber(row.payment_terms_days ?? 0, 0, 3650, 'Payment terms must be between 0 and 3650 days'),
      cadence: row.cadence, next_run_date: date(row.next_run_date),
      anchor_day: wholeNumber(row.anchor_day, 1, 31, 'Anchor day must be between 1 and 31'),
      is_active: true, archived_at: null,
    };
  },
  document_attachments: async (_ctx, row) => {
    const content = typeof row.content_base64 === 'string' ? row.content_base64 : '';
    const size = wholeNumber(row.byte_size, 1, 2_097_152, 'Files can be up to 2 MB');
    if (!content || content.length > 2_800_000 || !/^[A-Za-z0-9+/]+={0,2}$/.test(content)) {
      refuse('The file could not be read. Files can be up to 2 MB', '23514');
    }
    if (!RECORD_TYPES.includes(row.record_type)) refuse('Unknown record type', '23514');
    return {
      record_type: row.record_type, record_id: row.record_id ? docId(row.record_id) : null,
      file_name: required(row.file_name, 'File name is required'),
      media_type: text(row.media_type) || 'application/octet-stream',
      byte_size: size, archived_at: null, content,
    };
  },
  fixed_assets: async (ctx, row) => {
    const ids = [row.asset_account_id, row.accumulated_depreciation_account_id, row.depreciation_expense_account_id];
    if (new Set(ids).size !== 3) {
      refuse('Fixed asset, accumulated depreciation, and expense accounts must be different');
    }
    const [asset, contra, expense] = await accountsFor(ctx, ids);
    if (asset.type !== 'ASSET' || contra.type !== 'ASSET' || expense.type !== 'EXPENSE') {
      refuse('Fixed asset and contra accounts must be Assets; depreciation account must be Expense');
    }
    const cost = positive(row.cost, 'Cost must be greater than zero');
    const salvage = notNegative(row.salvage_value, 'Salvage value cannot be negative');
    if (salvage >= cost) refuse('Salvage value must be less than cost', '23514');
    return {
      name: required(row.name, 'Name is required'), purchase_date: date(row.purchase_date), cost,
      salvage_value: salvage,
      useful_life_months: wholeNumber(row.useful_life_months, 1, 1200, 'Useful life must be between 1 and 1200 months'),
      asset_account_id: ids[0], accumulated_depreciation_account_id: ids[1],
      depreciation_expense_account_id: ids[2], is_active: true,
    };
  },
};

function contextFor(tx, db, caller, access) {
  const ref = businessRef(db, access.business.id);
  return { tx, db, uid: caller.id, business: access.business, ref, col: (name) => ref.collection(name) };
}

export async function insertRow(tx, db, caller, op) {
  const build = Object.hasOwn(INSERTS, op.table) ? INSERTS[op.table] : refuse('This table cannot be written to', '42501');
  const given = op.values && typeof op.values === 'object' ? op.values : refuse('Nothing to save');
  const access = await standing(tx, db, caller, given.business_id);
  const may = op.table === 'accounts' ? access.canWrite : access.hasPremium;
  if (!access.isMember || !may) refuse('You do not have access to make this change', '42501');
  const ctx = contextFor(tx, db, caller, access);
  const { id = newId(), content, ...row } = await build(ctx, given);
  row.business_id = access.business.id;
  if (op.table === 'document_attachments') Object.assign(row, { uploaded_by: caller.id, uploaded_at: nowIso() });
  else if (op.table !== 'accounts') Object.assign(row, { created_by: caller.id, created_at: nowIso() });
  const ref = ctx.col(op.table).doc(id);
  tx.create(ref, row);
  // One Firestore document holds at most 1 MB, so a file is stored in parts.
  for (let at = 0; content && at < content.length; at += PART) {
    tx.create(ref.collection('parts').doc(String(at / PART).padStart(3, '0')), { text: content.slice(at, at + PART) });
  }
  return { id, ...row };
}

async function updateAccount(ctx, ref, old, patch) {
  const next = {};
  if ('name' in patch) next.name = required(patch.name, 'Account name is required');
  if ('description' in patch) next.description = text(patch.description) || null;
  if ('is_active' in patch) {
    if (typeof patch.is_active !== 'boolean') refuse('Choose whether the account is active');
    next.is_active = patch.is_active;
  }
  if (old.is_active && next.is_active === false) {
    if (old.system_account) refuse(`${old.name} is used by the posting rules and cannot be archived`, '23001');
    // The posting lock: nothing may move this balance while it is being read.
    await ctx.tx.get(ctx.col('counters').doc('journal'));
    const balance = (await accountEntries(ctx, old.id)).reduce((sum, entry) => sum + movementOf(entry, old.id), 0);
    if (balance !== 0) {
      refuse(`${old.name} still has a balance of ${(balance / 100).toFixed(2)}; clear it before archiving`, '23001');
    }
  }
  return next;
}

/** Update one row. `null` means no row the caller may change, which the app words itself. */
export async function updateRow(tx, db, caller, op) {
  const filters = readFilters(op.filters);
  const patch = op.values && typeof op.values === 'object' ? op.values : {};
  const columns = Object.keys(patch);
  if (columns.length === 0) refuse('Nothing to save');
  const only = (names) => {
    if (columns.some((name) => !names.includes(name))) refuse('That field cannot be changed', '42501');
  };

  if (op.table === 'businesses') {
    only(Object.keys(SETTINGS));
    const id = equalTo(filters, 'id');
    const access = await standing(tx, db, caller, id);
    if (!access.isMember || !access.isOwner) return null;
    const next = Object.fromEntries(columns.map((name) => [name, SETTINGS[name](patch[name])]));
    tx.update(businessRef(db, id), next);
    return { ...access.business, ...next };
  }

  const access = await standing(tx, db, caller, equalTo(filters, 'business_id'));
  const needsPremium = op.table !== 'accounts';
  if (!access.isMember || !(needsPremium ? access.hasPremium : access.canWrite)) return null;
  const ctx = contextFor(tx, db, caller, access);
  const ref = ctx.col(['accounts', 'bank_statement_lines', 'recurring_invoice_templates'].includes(op.table)
    ? op.table : refuse('This table cannot be changed', '42501')).doc(docId(equalTo(filters, 'id')));
  const snap = await tx.get(ref);
  if (!snap.exists) return null;
  const old = rowOf(snap);
  let next;
  if (op.table === 'accounts') {
    only(['name', 'description', 'is_active']);
    next = await updateAccount(ctx, ref, old, patch);
  } else if (op.table === 'bank_statement_lines') {
    only(['match_status', 'matched_journal_entry_id']);
    next = {
      match_status: patch.match_status ?? old.match_status,
      matched_journal_entry_id: patch.matched_journal_entry_id ?? null,
    };
    await checkStatementLine(ctx, { ...old, ...next });
  } else {
    only(['is_active']);
    if (typeof patch.is_active !== 'boolean') refuse('Choose whether the schedule is active');
    next = { is_active: patch.is_active };
  }
  tx.update(ref, next);
  return { ...old, ...next };
}

