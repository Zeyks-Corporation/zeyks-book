/** Premium modules: inventory, bank reconciliation, recurring invoices, fixed assets. */

import { refuse } from './errors.js';
import { Decimal, centsOf, rupees } from './decimal.js';
import {
  credit, debit, docId, lookupUnique, newId, nowIso, openForWriting, openJournal, optionalDate,
  readAccounts, rowOf, standing, text, today, businessRef,
} from './core.js';
import { addDays, planSale } from './posting.js';

/* ------------------------------- inventory ------------------------------- */

function stockNumber(value, message) {
  const parsed = Decimal.parse(value);
  if (parsed === null) return null;
  if (parsed.isNegative()) refuse(message);
  return rupees(parsed.cents());
}

const STOCK_FIELDS = [
  ['default_cost', 'Default cost cannot be negative'],
  ['reorder_point', 'Reorder point cannot be negative'],
  ['reorder_qty', 'Reorder quantity cannot be negative'],
];

export async function createItem(tx, db, caller, args) {
  const ctx = await openForWriting(tx, db, caller, args.p_business_id, { premium: true });
  const sku = text(args.p_sku);
  const name = text(args.p_name);
  if (!sku) refuse('SKU is required');
  if (!name) refuse('Name is required');
  const row = {
    business_id: ctx.business.id, sku, name,
    description: args.p_description ?? '',
    unit: text(args.p_unit) || 'pcs',
    category: text(args.p_category),
  };
  for (const [field, message] of STOCK_FIELDS) row[field] = stockNumber(args[`p_${field}`] ?? 0, message);
  const claim = await lookupUnique(ctx, 'sku', sku.toLowerCase());
  if (claim.holder) refuse(`SKU ${sku} already exists in this business`, '23505');
  const id = newId();
  claim.take(id);
  tx.create(ctx.col('inventory_items').doc(id), {
    ...row, is_active: true, created_at: nowIso(), created_by: ctx.uid,
    // Running totals, kept by every movement, so stock is one read per item.
    on_hand: 0, costed_quantity: 0, costed_value: 0,
  });
  return id;
}

export async function updateItem(tx, db, caller, args) {
  const ctx = await openForWriting(tx, db, caller, args.p_business_id, { premium: true });
  const ref = ctx.col('inventory_items').doc(docId(args.p_item_id, 'Item not found'));
  const old = await tx.get(ref);
  if (!old.exists) refuse('Item not found');
  const name = text(args.p_name ?? old.get('name'));
  if (!name) refuse('Name is required');
  const patch = { name };
  if (typeof args.p_description === 'string') patch.description = args.p_description;
  if (text(args.p_unit)) patch.unit = text(args.p_unit);
  if (typeof args.p_category === 'string') patch.category = text(args.p_category);
  if (typeof args.p_is_active === 'boolean') patch.is_active = args.p_is_active;
  for (const [field, message] of STOCK_FIELDS) {
    const value = stockNumber(args[`p_${field}`], message);
    if (value !== null) patch[field] = value;
  }
  tx.update(ref, patch);
  return null;
}

export async function archiveItem(tx, db, caller, args) {
  const ctx = await openForWriting(tx, db, caller, args.p_business_id, { premium: true });
  const message = 'Item not found or already archived';
  const ref = ctx.col('inventory_items').doc(docId(args.p_item_id, message));
  const item = await tx.get(ref);
  if (!item.exists || !item.get('is_active')) refuse(message);
  tx.update(ref, { is_active: false });
  return null;
}

const REASONS = { ADJUST_IN: 'IN', OPENING: 'IN', ADJUST_OUT: 'OUT', SCRAP: 'OUT' };

export async function recordAdjustment(tx, db, caller, args) {
  const ctx = await openForWriting(tx, db, caller, args.p_business_id, { premium: true });
  const direction = args.p_direction;
  if (direction !== 'IN' && direction !== 'OUT') refuse('Direction must be IN or OUT');
  const quantity = Decimal.parse(args.p_quantity);
  if (!quantity?.isPositive() || quantity.cents() <= 0) refuse('Quantity must be positive');
  const cost = stockNumber(args.p_unit_cost, 'Unit cost cannot be negative');
  const reason = text(args.p_reason ?? 'ADJUST_IN') || (direction === 'IN' ? 'ADJUST_IN' : 'ADJUST_OUT');
  if (!Object.hasOwn(REASONS, reason)) refuse('Adjustment reason must be ADJUST_IN, ADJUST_OUT, SCRAP or OPENING');
  if (REASONS[reason] !== direction) refuse(`Reason ${reason} requires direction ${REASONS[reason]}`);
  const date = optionalDate(args.p_date) ?? refuse('Date is required');
  const missing = 'Item is missing or archived';
  const ref = ctx.col('inventory_items').doc(docId(args.p_item_id, missing));
  const item = await tx.get(ref);
  if (!item.exists || !item.get('is_active')) refuse(missing);

  const units = quantity.cents();
  const signed = direction === 'IN' ? units : -units;
  const id = newId();
  const created = nowIso();
  tx.create(ctx.col('inventory_movements').doc(id), {
    business_id: ctx.business.id,
    item_id: ref.id,
    movement_date: date,
    direction,
    reason,
    quantity: rupees(units),
    unit_cost: cost,
    source_type: 'ADJUSTMENT',
    source_id: null,
    signed_quantity: rupees(signed),
    notes: args.p_notes ?? '',
    created_at: created,
    created_by: ctx.uid,
    sort_key: `${date}|${created}`,
  });
  const costed = direction === 'IN' && cost !== null;
  tx.update(ref, {
    on_hand: rupees(centsOf(item.get('on_hand')) + signed),
    costed_quantity: rupees(centsOf(item.get('costed_quantity')) + (costed ? units : 0)),
    // quantity × cost, in ten-thousandths of a rupee, so it stays a whole number.
    costed_value: item.get('costed_value') + (costed ? units * centsOf(cost) : 0),
  });
  return id;
}

/** An item as the stock report shows it: on hand, average cost and value. */
export function stockRow({ costed_quantity: quantity, costed_value: value, ...item }) {
  const average = quantity > 0 ? Math.round(value / centsOf(quantity)) : centsOf(item.default_cost);
  return { ...item, avg_cost: rupees(average), stock_value: (centsOf(item.on_hand) * average) / 10_000 };
}

/* ------------------------------ shared checks ---------------------------- */

/** These actions name only a record, so its business is found through the caller's memberships. */
async function findOwn(tx, db, caller, collection, idValue, missing) {
  const id = docId(idValue, missing);
  const mine = await tx.get(db.collection('business_memberships').where('user_id', '==', caller.id));
  if (mine.empty) refuse(missing);
  const refs = mine.docs.map((m) => businessRef(db, m.get('business_id')).collection(collection).doc(id));
  const found = (await tx.getAll(...refs)).find((snap) => snap.exists);
  if (!found) refuse(missing);
  const businessId = found.get('business_id');
  const access = await standing(tx, db, caller, businessId);
  if (!access.hasPremium) refuse('Premium owner or accountant access is required', '42501');
  const ref = businessRef(db, businessId);
  return {
    row: rowOf(found),
    ctx: { tx, db, uid: caller.id, business: access.business, ref, col: (name) => ref.collection(name) },
  };
}

/** Net movement of one account inside one entry, in paisa. */
export const movementOf = (entry, accountId) => entry.lines
  .filter((line) => line.account_id === accountId)
  .reduce((sum, line) => sum + centsOf(line.debit) - centsOf(line.credit), 0);

export async function accountEntries(ctx, accountId) {
  const found = await ctx.tx.get(ctx.col('journal_entries').where('account_ids', 'array-contains', accountId));
  return found.docs.map(rowOf);
}

/* ----------------------------- reconciliation ---------------------------- */

export async function finalizeReconciliation(tx, db, caller, args) {
  const { ctx, row } = await findOwn(tx, db, caller, 'bank_reconciliations', args.p_reconciliation_id, 'Reconciliation not found');
  if (row.status === 'RECONCILED') return null;
  const found = await tx.get(ctx.col('bank_statement_lines').where('reconciliation_id', '==', row.id));
  const lines = found.docs.map(rowOf);
  if (lines.length === 0 || lines.some((line) => line.match_status === 'UNMATCHED')) {
    refuse('Match or explicitly ignore every statement line before finishing');
  }
  const closing = centsOf(row.closing_balance);
  if (lines.reduce((sum, line) => sum + centsOf(line.amount), centsOf(row.opening_balance)) !== closing) {
    refuse('Statement lines do not add up to the closing balance');
  }
  const ledger = (await accountEntries(ctx, row.account_id))
    .filter((entry) => entry.transaction_date <= row.period_end)
    .reduce((sum, entry) => sum + movementOf(entry, row.account_id), 0);
  if (ledger !== closing) refuse('The ledger account balance does not equal the statement closing balance');
  tx.update(ctx.col('bank_reconciliations').doc(row.id), { status: 'RECONCILED', reconciled_at: nowIso() });
  return null;
}

/* --------------------------- recurring invoices -------------------------- */

const MONTHS = { MONTHLY: 1, QUARTERLY: 3, YEARLY: 12 };

/** The next date on a schedule; a month too short for the anchor day uses its last day. */
export function nextRun(date, cadence, anchorDay) {
  if (cadence === 'WEEKLY') return addDays(date, 7);
  const [year, month] = date.split('-').map(Number);
  const last = new Date(Date.UTC(year, month - 1 + MONTHS[cadence] + 1, 0));
  last.setUTCDate(Math.min(anchorDay, last.getUTCDate()));
  return last.toISOString().slice(0, 10);
}

export async function generateRecurring(tx, db, caller, args) {
  const missing = 'Active recurring invoice template not found';
  const { ctx, row } = await findOwn(tx, db, caller, 'recurring_invoice_templates', args.p_template_id, missing);
  if (!row.is_active || row.archived_at) refuse(missing);
  const date = row.next_run_date;
  if (date > today(ctx.business.timezone)) refuse(`This invoice is not due until ${date}`);

  const net = Decimal.parse(row.quantity).times(Decimal.parse(row.unit_price)).minus(Decimal.parse(row.discount)).cents();
  if (net <= 0) refuse('Recurring invoice total must be positive');
  const tax = ctx.business.vat_registered
    ? Decimal.ofCents(net).ratioCents(Decimal.parse(ctx.business.vat_rate), Decimal.parse(100)) : 0;
  const runRef = ctx.col('recurring_invoice_runs').doc(`${row.id}_${date}`);
  if ((await tx.get(runRef)).exists) refuse('This scheduled invoice has already been generated');

  const post = await planSale(ctx, {
    p_customer_name: row.customer_name,
    p_invoice_number: `REC-${row.id.replaceAll('-', '').slice(0, 8).toUpperCase()}-${date.replaceAll('-', '')}`,
    p_date: date,
    p_subtotal: rupees(net),
    p_discount_total: row.discount,
    p_tax_amount: rupees(tax),
    p_total_amount: rupees(net + tax),
    p_notes: `Generated from recurring invoice schedule ${row.id}`,
    p_items: [{
      line_no: 1, description: row.description, quantity: row.quantity,
      unit_price: row.unit_price, discount: row.discount, total: rupees(net),
    }],
    p_payment_terms_days: row.payment_terms_days,
  });
  const saleId = post().sale.id;
  const next = nextRun(date, row.cadence, row.anchor_day);
  tx.create(runRef, {
    business_id: ctx.business.id, template_id: row.id, scheduled_date: date,
    sale_id: saleId, created_by: ctx.uid, created_at: nowIso(),
  });
  tx.update(ctx.col('recurring_invoice_templates').doc(row.id), { next_run_date: next });
  return { sale_id: saleId, scheduled_date: date, next_run_date: next };
}

/* ------------------------------ depreciation ----------------------------- */

export async function postDepreciation(tx, db, caller, args) {
  const missing = 'Active fixed asset not found';
  const { ctx, row } = await findOwn(tx, db, caller, 'fixed_assets', args.p_asset_id, missing);
  if (!row.is_active) refuse(missing);
  const period = optionalDate(args.p_period_end) ?? refuse('Date is required');
  if (period > today(ctx.business.timezone) || period < row.purchase_date) {
    refuse('Depreciation period must be between the purchase date and today');
  }
  if (addDays(period, 1).slice(8) !== '01') refuse('Use the final day of the depreciation month');

  const writeEntry = await openJournal(ctx);
  const found = await tx.get(ctx.col('fixed_asset_depreciations').where('asset_id', '==', row.id));
  const booked = found.docs.map(rowOf);
  if (booked.some((item) => item.period_end === period)) refuse('Depreciation is already posted for this period');
  const base = centsOf(row.cost) - centsOf(row.salvage_value);
  const amount = Math.min(
    Decimal.ofCents(base).ratioCents(Decimal.parse(1), Decimal.parse(row.useful_life_months)),
    base - booked.reduce((sum, item) => sum + centsOf(item.amount), 0),
  );
  if (amount <= 0) refuse('The asset is fully depreciated');
  const accounts = await readAccounts(ctx, [row.depreciation_expense_account_id, row.accumulated_depreciation_account_id]);
  const expense = accounts.get(row.depreciation_expense_account_id);
  const contra = accounts.get(row.accumulated_depreciation_account_id);
  if (expense?.type !== 'EXPENSE') refuse('Depreciation expense account must be an Expense account');
  if (contra?.type !== 'ASSET') refuse('Accumulated depreciation account must be an Asset account');

  const entry = writeEntry({
    date: period,
    description: `Depreciation — ${row.name}`,
    reference: `DEP-${row.id.replaceAll('-', '').slice(0, 8).toUpperCase()}-${period.slice(0, 7).replace('-', '')}`,
    sourceType: 'MANUAL',
    sourceId: row.id,
    lines: [debit(expense, amount), credit(contra, amount)],
  });
  tx.create(ctx.col('fixed_asset_depreciations').doc(newId()), {
    business_id: ctx.business.id, asset_id: row.id, period_end: period, amount: rupees(amount),
    journal_entry_id: entry.id, created_by: ctx.uid, created_at: nowIso(),
  });
  return entry.id;
}
