/**
 * Posting and voiding: sales, purchases, expenses and settlements.
 *
 * Every function runs inside one Firestore transaction, so a document, its
 * journal entry and its payment are either all saved or not saved at all.
 * Nothing posted is ever edited or deleted; a mistake is reversed.
 */

import { refuse } from './errors.js';
import { Decimal, centsOf, rupees, show, taxInsideGross, taxOnNet } from './decimal.js';
import {
  METHODS, SETTLE_CODES, credit, dayPrefix, debit, docId, documentRow, entryRow, itemRows, lineRows,
  lookupUnique, newId, nowIso, openForWriting, openJournal, optionalDate, readAccounts,
  requireAccount, reserveReference, resolveParty, reversalOf, rowOf, settlementAccount, text, today,
  wholeNumber,
} from './core.js';

const ZERO = new Decimal(0n, 0);
const MAX_LINES = 500;

/* -------------------------------- checking ------------------------------- */

function pastDate(ctx, value, label) {
  const date = optionalDate(value);
  if (!date) refuse('Date is required');
  const zone = ctx.business.timezone || 'Asia/Kathmandu';
  const now = today(zone);
  if (date > now) refuse(`${label} date ${date} cannot be in the future (today in ${zone} is ${now})`);
  return date;
}

function moneyCents(value, label) {
  if (!value.isMoney()) refuse(`${label} must be a numeric(14,2) amount with at most 2 decimal places`);
  return value.cents();
}

/** The amounts at the foot of an invoice or a bill. */
function readTotals(args) {
  const subtotal = Decimal.parse(args.p_subtotal);
  const discount = Decimal.parse(args.p_discount_total) ?? ZERO;
  const tax = Decimal.parse(args.p_tax_amount) ?? ZERO;
  const total = Decimal.parse(args.p_total_amount);
  const upfront = Decimal.parse(args.p_upfront_paid) ?? ZERO;
  if (!subtotal || subtotal.isNegative()) refuse('Subtotal cannot be negative');
  if (discount.isNegative()) refuse('Discount total cannot be negative');
  if (tax.isNegative()) refuse('Tax amount cannot be negative');
  if (!total || !total.isPositive()) refuse('Total amount must be greater than zero');
  if (upfront.isNegative()) refuse('Upfront paid cannot be negative');
  if (upfront.compare(total) > 0) refuse('Upfront paid cannot exceed total amount');
  if (!total.equals(subtotal.plus(tax))) refuse('Total amount must equal subtotal plus tax amount');
  const cents = {
    subtotal: moneyCents(subtotal, 'Subtotal'),
    discount: moneyCents(discount, 'Discount total'),
    tax: moneyCents(tax, 'Tax amount'),
    total: moneyCents(total, 'Total amount'),
    upfront: moneyCents(upfront, 'Upfront paid'),
  };
  const method = args.p_payment_method ?? 'CASH';
  if (!METHODS.includes(method)) refuse(`Invalid payment method: ${method}`);
  return { ...cents, method };
}

/** The lines of an invoice or a bill, checked one by one and then against the foot. */
function readItems(raw, totals, label, { exact }) {
  if (!Array.isArray(raw) || raw.length === 0) refuse('At least one line item is required');
  if (raw.length > MAX_LINES) refuse(`One document can hold at most ${MAX_LINES} lines`);
  let itemsTotal = 0;
  let discounts = 0;
  const numbers = new Set();
  const items = raw.map((item) => {
    const lineNo = wholeNumber(item?.line_no, 1, 32767, 'Line number must be positive');
    const quantity = Decimal.parse(item.quantity);
    const price = Decimal.parse(item.unit_price);
    const discount = Decimal.parse(item.discount) ?? ZERO;
    const total = Decimal.parse(item.total);
    if (!quantity || !quantity.isPositive()) refuse('Quantity must be positive');
    if (!price || price.isNegative()) refuse('Unit price cannot be negative');
    if (discount.isNegative()) refuse('Discount cannot be negative');
    if (!total || total.isNegative()) refuse('Line total cannot be negative');
    const gross = quantity.times(price);
    if (discount.compare(Decimal.ofCents(gross.cents())) > 0) {
      refuse(`Discount cannot exceed line gross value on line ${lineNo}`);
    }
    const expected = gross.minus(discount).cents();
    if (!total.equals(Decimal.ofCents(expected))) {
      refuse(`Line ${lineNo} total (${item.total}) does not equal quantity * unit_price - discount (${show(expected)})`);
    }
    if (exact && ![quantity, price, discount, total].every((n) => n.isMoney())) {
      refuse(`Line ${lineNo} amounts must fit numeric(14,2) with at most 2 decimal places`);
    }
    if (quantity.cents() <= 0) refuse('Quantity must be at least 0.01');
    itemsTotal += expected;
    discounts += discount.cents();
    numbers.add(lineNo);
    return {
      id: newId(),
      line_no: lineNo,
      description: item.description === null || item.description === undefined ? '' : String(item.description),
      quantity: rupees(quantity.cents()),
      unit_price: rupees(price.cents()),
      discount: rupees(discount.cents()),
      total: rupees(expected),
      inventory_item_id: null,
    };
  });
  if (numbers.size !== items.length) refuse('Duplicate line numbers are not allowed');
  if (totals.discount !== discounts) {
    refuse(`${label} discount total (${show(totals.discount)}) does not match sum of line discounts (${show(discounts)})`);
  }
  if (totals.subtotal !== itemsTotal && totals.total !== itemsTotal) {
    refuse(`${label} amounts do not agree with line items: subtotal (${show(totals.subtotal)}) or total `
      + `(${show(totals.total)}) must equal items total (${show(itemsTotal)})`);
  }
  return { items: items.sort((a, b) => a.line_no - b.line_no), itemsTotal };
}

const termsOf = (value) => wholeNumber(value ?? 0, 0, 3650,
  `Payment terms must be between 0 and 3650 days, got ${value}`);

export function addDays(date, days) {
  const at = new Date(`${date}T00:00:00Z`);
  at.setUTCDate(at.getUTCDate() + days);
  return at.toISOString().slice(0, 10);
}

function readKey(value) {
  const key = text(value) || null;
  if (key && key.length > 200) refuse('Idempotency key is too long (max 200 characters)');
  return key;
}

const same = (a, b) => JSON.stringify(a) === JSON.stringify(b);

function paymentRow(ctx, fields) {
  return {
    business_id: ctx.business.id,
    status: 'COMPLETED',
    linked_sale_id: null,
    linked_purchase_id: null,
    gateway_transaction_id: null,
    doc_status: 'POSTED',
    created_at: nowIso(),
    created_by: ctx.uid,
    idempotency_key: null,
    requested_reference: null,
    ...fields,
  };
}

const paymentTaken = (value) => `Payment reference ${value} already exists in this business`;

async function readRow(ctx, collection, id) {
  const snap = await ctx.tx.get(ctx.col(collection).doc(id));
  return snap.exists ? rowOf(snap) : null;
}

/* ---------------------------------- sale --------------------------------- */

const salePrint = (row, items) => [
  row.customer_name.trim().toLowerCase(), row.date, row.payment_terms_days,
  centsOf(row.subtotal), centsOf(row.discount_total), centsOf(row.tax_amount), centsOf(row.total_amount),
  centsOf(row.upfront_paid), row.payment_method, text(row.notes),
  row.cost_of_goods === null ? null : centsOf(row.cost_of_goods),
  items.map((item) => [item.line_no, item.description.trim(), centsOf(item.quantity),
    centsOf(item.unit_price), centsOf(item.discount), centsOf(item.total)]),
];

const saleResult = (sale, entry, payment) => ({
  sale: documentRow(sale),
  items: itemRows(sale, 'sale_id'),
  journal_entry: entryRow(entry),
  journal_lines: lineRows(entry),
  payment,
});

/** Read half of a sale. The returned function does all the writing. */
export async function planSale(ctx, args) {
  const party = await resolveParty(ctx, 'customers', 'Customer', args.p_customer_id, args.p_customer_name);
  const date = pastDate(ctx, args.p_date, 'Sale');
  const terms = termsOf(args.p_payment_terms_days);
  const totals = readTotals(args);
  const costValue = Decimal.parse(args.p_cost_of_goods);
  if (costValue?.isNegative()) refuse('Cost of goods cannot be negative');
  const cost = costValue ? costValue.cents() : null;
  const { items } = readItems(args.p_items, totals, 'Sale', { exact: false });

  // The same request sent again, after its answer was lost: give back the first sale.
  const key = readKey(args.p_idempotency_key);
  const claim = key ? await lookupUnique(ctx, 'sale_key', key) : null;
  if (claim?.holder) {
    const existing = await readRow(ctx, 'sales', claim.holder);
    const asked = {
      customer_name: party.name, date, payment_terms_days: terms, subtotal: rupees(totals.subtotal),
      discount_total: rupees(totals.discount), tax_amount: rupees(totals.tax), total_amount: rupees(totals.total),
      upfront_paid: rupees(totals.upfront), payment_method: totals.method, notes: args.p_notes ?? null,
      cost_of_goods: cost === null ? null : rupees(cost),
    };
    if (!same(salePrint(asked, items), salePrint(existing, existing.items))) {
      refuse('Idempotency key was already used with a different sale request', '23505');
    }
    const entry = await readRow(ctx, 'journal_entries', existing.journal_entry_id);
    const paid = await ctx.tx.get(ctx.col('payments').where('linked_sale_id', '==', existing.id));
    const payment = paid.docs.map(rowOf).sort((a, b) => (a.created_at < b.created_at ? -1 : 1))[0] ?? null;
    return () => saleResult(existing, entry, payment);
  }

  const tracksCost = ctx.business.track_inventory && cost > 0;
  const accounts = await readAccounts(ctx, [...SETTLE_CODES, '1030', '4010', '2020', '5010', '1060']);
  const settle = settlementAccount(accounts, totals.method);
  const receivable = requireAccount(accounts, '1030', 'Accounts receivable (1030) is missing from chart of accounts');
  const revenue = requireAccount(accounts, '4010', 'Sales revenue (4010) is missing from chart of accounts');

  const onCredit = totals.total - totals.upfront;
  const lines = [];
  if (totals.upfront > 0) lines.push(debit(settle, totals.upfront));
  if (onCredit > 0) lines.push(debit(receivable, onCredit));
  lines.push(credit(revenue, totals.total - totals.tax));
  if (totals.tax > 0) {
    lines.push(credit(requireAccount(accounts, '2020', 'VAT payable (2020) is missing from chart of accounts'), totals.tax));
  }
  if (tracksCost) {
    lines.push(debit(requireAccount(accounts, '5010', 'Cost of goods sold (5010) is missing from chart of accounts'), cost));
    lines.push(credit(requireAccount(accounts, '1060', 'Inventory (1060) is missing from chart of accounts'), cost));
  }

  const invoice = await reserveReference(ctx, 'sale', {
    requested: text(args.p_invoice_number),
    prefix: dayPrefix('INV', date),
    taken: (value) => `Invoice number ${value} already exists in this business`,
  });
  const receipt = totals.upfront > 0
    ? await reserveReference(ctx, 'payment', { requested: `REC-${invoice.value}`, taken: paymentTaken })
    : null;
  const writeEntry = await openJournal(ctx);

  return () => {
    const saleId = newId();
    party.save();
    invoice.take(saleId);
    claim?.take(saleId);
    const entry = writeEntry({
      date,
      description: `Sale ${invoice.value} — ${party.name}`,
      reference: invoice.value,
      sourceType: 'SALE',
      sourceId: saleId,
      lines,
    });
    const sale = {
      business_id: ctx.business.id,
      customer_id: party.id,
      customer_name: party.name,
      invoice_number: invoice.value,
      date,
      payment_terms_days: terms,
      due_date: addDays(date, terms),
      subtotal: rupees(totals.subtotal),
      discount_total: rupees(totals.discount),
      tax_amount: rupees(totals.tax),
      total_amount: rupees(totals.total),
      upfront_paid: rupees(totals.upfront),
      payment_method: totals.method,
      cost_of_goods: cost === null ? null : rupees(cost),
      status: 'POSTED',
      notes: args.p_notes ?? null,
      journal_entry_id: entry.id,
      created_at: nowIso(),
      created_by: ctx.uid,
      items,
    };
    ctx.tx.create(ctx.col('sales').doc(saleId), sale);

    let payment = null;
    if (receipt) {
      const id = newId();
      receipt.take(id);
      const row = paymentRow(ctx, {
        reference: receipt.value,
        date,
        amount: rupees(totals.upfront),
        payment_method: totals.method,
        payment_type: 'INCOMING',
        linked_sale_id: saleId,
        party_name: party.name,
        notes: args.p_notes ?? `Upfront payment for ${invoice.value}`,
        journal_entry_id: entry.id,
      });
      ctx.tx.create(ctx.col('payments').doc(id), row);
      payment = { id, ...row };
    }
    return saleResult({ id: saleId, ...sale }, entry, payment);
  };
}

export async function postSale(tx, db, caller, args) {
  const ctx = await openForWriting(tx, db, caller, args.p_business_id);
  return (await planSale(ctx, args))();
}

/* -------------------------------- purchase ------------------------------- */

const purchasePrint = (row, items) => [
  row.supplier_id, row.supplier_name.trim().toLowerCase(), row.date, row.payment_terms_days,
  centsOf(row.subtotal), centsOf(row.discount_total), centsOf(row.tax_amount), centsOf(row.total_amount),
  centsOf(row.upfront_paid), row.payment_method, text(row.notes), row.price_includes_vat === true,
  items.map((item) => [item.line_no, item.description.trim(), centsOf(item.quantity),
    centsOf(item.unit_price), centsOf(item.discount), centsOf(item.total)]),
];

export async function postPurchase(tx, db, caller, args) {
  const ctx = await openForWriting(tx, db, caller, args.p_business_id);
  const { business } = ctx;
  const date = pastDate(ctx, args.p_date, 'Purchase');
  const totals = readTotals(args);
  const { items, itemsTotal } = readItems(args.p_items, totals, 'Purchase', { exact: true });

  if (!business.vat_registered && totals.tax > 0) {
    refuse('This business is not registered for VAT; tax amount must be zero');
  }
  let vatMode = null;
  if (totals.tax > 0) {
    const rate = Decimal.parse(business.vat_rate);
    if (!rate?.isPositive()) refuse('A VAT rate is required to post a taxed purchase');
    vatMode = typeof args.p_price_includes_vat === 'boolean'
      ? args.p_price_includes_vat : totals.total === itemsTotal;
    const expected = vatMode ? taxInsideGross(totals.total, rate) : taxOnNet(totals.subtotal, rate);
    if (Math.abs(totals.tax - expected) > 1) {
      refuse(`Tax amount ${show(totals.tax)} does not match the applicable VAT of ${show(expected)} at ${business.vat_rate}%`);
    }
  }
  const terms = termsOf(args.p_payment_terms_days);
  const party = await resolveParty(ctx, 'suppliers', 'Supplier', args.p_supplier_id, args.p_supplier_name);

  const givenKey = args.p_idempotency_key ?? null;
  if (givenKey !== null && !text(givenKey)) refuse('Idempotency key cannot be blank');
  const key = readKey(givenKey);
  const claim = key ? await lookupUnique(ctx, 'purchase_key', key) : null;

  const fields = {
    business_id: business.id,
    supplier_id: party.id,
    supplier_name: party.name,
    date,
    payment_terms_days: terms,
    due_date: addDays(date, terms),
    subtotal: rupees(totals.subtotal),
    discount_total: rupees(totals.discount),
    tax_amount: rupees(totals.tax),
    total_amount: rupees(totals.total),
    upfront_paid: rupees(totals.upfront),
    payment_method: totals.method,
    status: 'POSTED',
    notes: args.p_notes ?? null,
    idempotency_key: key,
    price_includes_vat: vatMode,
  };

  if (claim?.holder) {
    const existing = await readRow(ctx, 'purchases', claim.holder);
    if (!same(purchasePrint(fields, items), purchasePrint(existing, existing.items))) {
      refuse('Idempotency key was already used with a different purchase request', '23505');
    }
    const entry = await readRow(ctx, 'journal_entries', existing.journal_entry_id);
    const paid = await tx.get(ctx.col('payments').where('linked_purchase_id', '==', existing.id));
    const payment = paid.docs.map(rowOf).sort((a, b) => (a.created_at < b.created_at ? -1 : 1))[0] ?? null;
    return purchaseResult(existing, entry, payment);
  }

  const accounts = await readAccounts(ctx, [...SETTLE_CODES, '1060', '5010', '1070', '2010']);
  const settle = settlementAccount(accounts, totals.method);
  const target = requireAccount(accounts, business.track_inventory ? '1060' : '5010');
  const onCredit = totals.total - totals.upfront;
  const lines = [debit(target, totals.total - totals.tax)];
  if (totals.tax > 0) {
    lines.push(debit(requireAccount(accounts, '1070', 'VAT receivable (1070) is missing from chart of accounts'), totals.tax));
  }
  if (totals.upfront > 0) lines.push(credit(settle, totals.upfront));
  if (onCredit > 0) {
    lines.push(credit(requireAccount(accounts, '2010', 'Accounts payable (2010) is missing from chart of accounts'), onCredit));
  }

  const reference = await reserveReference(ctx, 'purchase', {
    requested: text(args.p_reference_number),
    prefix: dayPrefix('PO', date),
    taken: (value) => `Purchase reference ${value} already exists in this business`,
  });
  const voucher = totals.upfront > 0
    ? await reserveReference(ctx, 'payment', { requested: `PAY-${reference.value}`, taken: paymentTaken })
    : null;
  const writeEntry = await openJournal(ctx);

  // Reads are done; from here on the transaction only writes.
  const purchaseId = newId();
  party.save();
  claim?.take(purchaseId);
  reference.take(purchaseId);
  const entry = writeEntry({
    date,
    description: `Purchase ${reference.value} — ${party.name}`,
    reference: reference.value,
    sourceType: 'PURCHASE',
    sourceId: purchaseId,
    lines,
  });
  const purchase = {
    ...fields,
    reference_number: reference.value,
    journal_entry_id: entry.id,
    created_at: nowIso(),
    created_by: ctx.uid,
    items,
  };
  tx.create(ctx.col('purchases').doc(purchaseId), purchase);
  let payment = null;
  if (voucher) {
    const id = newId();
    voucher.take(id);
    const row = paymentRow(ctx, {
      reference: voucher.value,
      date,
      amount: rupees(totals.upfront),
      payment_method: totals.method,
      payment_type: 'OUTGOING',
      linked_purchase_id: purchaseId,
      party_name: party.name,
      notes: args.p_notes ?? `Upfront payment for ${reference.value}`,
      journal_entry_id: entry.id,
    });
    tx.create(ctx.col('payments').doc(id), row);
    payment = { id, ...row };
  }
  return purchaseResult({ id: purchaseId, ...purchase }, entry, payment);
}

const purchaseResult = (purchase, entry, payment) => ({
  purchase: documentRow(purchase),
  items: itemRows(purchase, 'purchase_id'),
  journal_entry: entryRow(entry),
  journal_lines: lineRows(entry),
  payment,
});

/* --------------------------------- expense ------------------------------- */

const expensePrint = (row) => [
  row.account_id, row.date, centsOf(row.amount), centsOf(row.tax_amount), centsOf(row.total_amount),
  row.payment_method, row.description.trim(), text(row.notes), row.price_includes_vat === true,
];

export async function postExpense(tx, db, caller, args) {
  const ctx = await openForWriting(tx, db, caller, args.p_business_id);
  const { business } = ctx;
  const date = pastDate(ctx, args.p_date, 'Expense');

  const amountValue = Decimal.parse(args.p_amount);
  const taxValue = Decimal.parse(args.p_tax_amount) ?? ZERO;
  const totalValue = Decimal.parse(args.p_total_amount);
  if (!amountValue?.isPositive()) refuse('Amount must be greater than zero');
  if (taxValue.isNegative()) refuse('Tax amount cannot be negative');
  if (!totalValue?.isPositive()) refuse('Total amount must be greater than zero');
  if (!totalValue.equals(Decimal.ofCents(amountValue.plus(taxValue).cents()))) {
    refuse('Total amount must equal amount plus tax amount');
  }
  const method = text(args.p_payment_method ?? 'CASH').toUpperCase();
  if (!METHODS.includes(method)) refuse(`Invalid payment method: ${args.p_payment_method}`);
  const amount = moneyCents(amountValue, 'Amount');
  const tax = moneyCents(taxValue, 'Tax amount');
  const total = moneyCents(totalValue, 'Total amount');
  const description = text(args.p_description);
  if (!description) refuse('Description is required');
  const key = readKey(args.p_idempotency_key);

  const missing = 'Expense account does not belong to this business or does not exist';
  const accountId = docId(args.p_account_id, missing);
  const accounts = await readAccounts(ctx, [accountId, ...SETTLE_CODES, '1070']);
  const account = requireAccount(accounts, accountId, missing);
  if (account.type !== 'EXPENSE') refuse(`Expense account must be an EXPENSE account, not ${account.type}`);
  if (!account.is_active) refuse(`Expense account ${account.code} is archived`);
  if (account.code === '5010') {
    refuse('Cost of goods sold (5010) is reserved for purchases; choose an operating expense account');
  }

  const claim = key ? await lookupUnique(ctx, 'expense_key', key) : null;
  const existing = claim?.holder ? await readRow(ctx, 'expenses', claim.holder) : null;

  let vatMode = null;
  if (tax === 0) vatMode = false;
  else if (typeof args.p_price_includes_vat === 'boolean') vatMode = args.p_price_includes_vat;
  else if (existing) vatMode = existing.price_includes_vat === true;

  const fields = {
    business_id: business.id,
    account_id: account.id,
    category_name: account.name,
    date,
    description,
    amount: rupees(amount),
    tax_amount: rupees(tax),
    total_amount: rupees(total),
    payment_method: method,
    status: 'POSTED',
    notes: text(args.p_notes) || null,
    idempotency_key: key,
  };

  if (existing) {
    if (!same(expensePrint({ ...fields, price_includes_vat: vatMode }), expensePrint(existing))) {
      refuse('Idempotency key was already used with a different expense request', '23505');
    }
    const entry = await readRow(ctx, 'journal_entries', existing.journal_entry_id);
    return { expense: existing, journal_entry: entryRow(entry), journal_lines: lineRows(entry) };
  }

  if (tax > 0) {
    if (!business.vat_registered) refuse('This business is not registered for VAT; tax amount must be zero');
    const rate = Decimal.parse(business.vat_rate);
    if (!rate?.isPositive()) refuse('A VAT rate is required to post a taxed expense');
    const onTop = taxOnNet(amount, rate);
    const inside = taxInsideGross(total, rate);
    const matches = (expected) => Math.abs(tax - expected) <= 1;
    const wrong = (label, expected) =>
      refuse(`Tax amount ${show(tax)} does not match the ${label} of ${show(expected)} at ${business.vat_rate}%`);
    if (vatMode === null) {
      if (matches(inside) && !matches(onTop)) vatMode = true;
      else if (matches(onTop)) vatMode = false;
      else wrong('applicable VAT', onTop);
    } else if (vatMode && !matches(inside)) wrong('inclusive VAT', inside);
    else if (!vatMode && !matches(onTop)) wrong('VAT', onTop);
  }

  const settle = settlementAccount(accounts, method);
  const lines = [debit(account, amount)];
  if (tax > 0) {
    lines.push(debit(requireAccount(accounts, '1070', 'VAT receivable (1070) is missing from chart of accounts'), tax));
  }
  lines.push(credit(settle, total));

  const reference = await reserveReference(ctx, 'expense', {
    requested: text(args.p_reference),
    prefix: dayPrefix('EXP', date),
    taken: (value) => `Expense reference ${value} already exists in this business`,
  });
  const writeEntry = await openJournal(ctx);

  const expenseId = newId();
  claim?.take(expenseId);
  reference.take(expenseId);
  const entry = writeEntry({
    date,
    description: `${account.name} — ${description}`,
    reference: reference.value,
    sourceType: 'EXPENSE',
    sourceId: expenseId,
    lines,
  });
  const expense = {
    ...fields,
    reference: reference.value,
    price_includes_vat: vatMode,
    journal_entry_id: entry.id,
    created_at: nowIso(),
    created_by: ctx.uid,
  };
  tx.create(ctx.col('expenses').doc(expenseId), expense);
  return {
    expense: { id: expenseId, ...expense },
    journal_entry: entryRow(entry),
    journal_lines: lineRows(entry),
  };
}

/* ------------------------------- settlement ------------------------------ */

const DOCUMENTS = {
  SALE: { collection: 'sales', link: 'linked_sale_id', party: 'customer_name' },
  PURCHASE: { collection: 'purchases', link: 'linked_purchase_id', party: 'supplier_name' },
  EXPENSE: { collection: 'expenses', link: null, party: null },
};

const paymentPrint = (row) => [
  row.linked_sale_id, row.linked_purchase_id, centsOf(row.amount), row.payment_method, row.date,
  text(row.notes), text(row.requested_reference),
];

export async function postPayment(tx, db, caller, args) {
  const ctx = await openForWriting(tx, db, caller, args.p_business_id);
  const type = text(args.p_document_type).toUpperCase();
  if (type !== 'SALE' && type !== 'PURCHASE') {
    refuse('Unsupported document type: only SALE and PURCHASE can be settled');
  }
  const kind = DOCUMENTS[type];
  const missing = 'Document not found in this business';
  const document = await readRow(ctx, kind.collection, docId(args.p_document_id, missing));
  if (!document) refuse(missing);
  if (document.status === 'VOIDED') {
    refuse('Document is voided: settled money must be reversed before it can be settled again');
  }
  const origin = await readRow(ctx, 'journal_entries', document.journal_entry_id);
  if (!origin || origin.source_type !== type || origin.source_id !== document.id) {
    refuse("The document's journal entry does not belong to it (source mismatch)", '23514');
  }

  const method = text(args.p_payment_method ?? 'CASH').toUpperCase();
  if (!METHODS.includes(method)) refuse(`Invalid payment method: ${args.p_payment_method}`);
  const amountValue = Decimal.parse(args.p_amount);
  if (!amountValue?.isPositive()) refuse('Amount must be greater than zero');
  const amount = moneyCents(amountValue, 'Amount');
  const date = pastDate(ctx, args.p_date || today(ctx.business.timezone), 'Settlement');
  const requested = text(args.p_reference);
  if (requested.length > 100) refuse('Reference is too long (max 100 characters)');
  const key = readKey(args.p_idempotency_key);

  const fields = {
    date,
    amount: rupees(amount),
    payment_method: method,
    payment_type: type === 'SALE' ? 'INCOMING' : 'OUTGOING',
    linked_sale_id: null,
    linked_purchase_id: null,
    [kind.link]: document.id,
    party_name: document[kind.party],
    notes: text(args.p_notes) || null,
    idempotency_key: key,
    requested_reference: requested || null,
  };

  const claim = key ? await lookupUnique(ctx, 'payment_key', key) : null;
  if (claim?.holder) {
    const existing = await readRow(ctx, 'payments', claim.holder);
    if (!same(paymentPrint(fields), paymentPrint(existing))) {
      refuse('Idempotency key was already used with a different settlement request', '23505');
    }
    const entry = await readRow(ctx, 'journal_entries', existing.journal_entry_id);
    return paymentResult(existing, document, entry);
  }

  // The lock comes before the balance: a second receipt for the same invoice
  // waits here and then counts the first one.
  const writeEntry = await openJournal(ctx);
  const earlier = await tx.get(ctx.col('payments').where(kind.link, '==', document.id));
  const settled = earlier.docs.map(rowOf)
    .filter((row) => row.status === 'COMPLETED' && row.doc_status === 'POSTED')
    .reduce((sum, row) => sum + centsOf(row.amount), 0);
  const due = centsOf(document.total_amount) - settled;
  if (due <= 0) {
    refuse(`Document has no outstanding balance (total ${show(centsOf(document.total_amount))}, already settled ${show(settled)})`);
  }
  if (amount > due) {
    refuse(`Amount ${show(amount)} exceeds the outstanding balance of ${show(due)} on this document`);
  }

  const reference = await reserveReference(ctx, 'payment', {
    requested, prefix: dayPrefix(type === 'SALE' ? 'RCP' : 'PAY', date), taken: paymentTaken,
  });
  const counterCode = type === 'SALE' ? '1030' : '2010';
  const accounts = await readAccounts(ctx, [...SETTLE_CODES, counterCode]);
  const settle = settlementAccount(accounts, method);
  const counter = requireAccount(accounts, counterCode);

  const paymentId = newId();
  claim?.take(paymentId);
  reference.take(paymentId);
  const entry = writeEntry({
    date,
    description: `Settlement ${type === 'SALE' ? 'from' : 'to'} ${fields.party_name}`,
    reference: reference.value,
    sourceType: 'PAYMENT',
    sourceId: paymentId,
    lines: type === 'SALE'
      ? [debit(settle, amount), credit(counter, amount)]
      : [debit(counter, amount), credit(settle, amount)],
  });
  const payment = paymentRow(ctx, { ...fields, reference: reference.value, journal_entry_id: entry.id });
  tx.create(ctx.col('payments').doc(paymentId), payment);
  return paymentResult({ id: paymentId, ...payment }, document, entry);
}

const paymentResult = (payment, document, entry) => ({
  payment,
  document: documentRow(document),
  journal_entry: entryRow(entry),
  journal_lines: lineRows(entry),
});

/* --------------------------------- voiding ------------------------------- */

const voidResult = (original, reversal) => ({
  original_journal_entry: entryRow(original),
  reversal_journal_entry: entryRow(reversal),
  reversal_journal_lines: lineRows(reversal),
});

export async function voidDocument(tx, db, caller, args) {
  const ctx = await openForWriting(tx, db, caller, args.p_business_id);
  const type = text(args.p_document_type).toUpperCase();
  const kind = Object.hasOwn(DOCUMENTS, type) ? DOCUMENTS[type] : null;
  if (!kind) refuse(`Unsupported document type: ${args.p_document_type ?? 'null'}`);
  const missing = 'Document not found in this business';
  const document = await readRow(ctx, kind.collection, docId(args.p_document_id, missing));
  if (!document) refuse(missing);
  const writeEntry = await openJournal(ctx);
  const original = await readRow(ctx, 'journal_entries', document.journal_entry_id);
  if (!original) refuse('The journal entry for this document is missing', '23514');
  if (original.source_type !== type || original.source_id !== document.id) {
    refuse(`Journal entry ${original.reference} does not belong to this ${type.toLowerCase()} (source mismatch)`, '23514');
  }

  const linked = kind.link
    ? (await tx.get(ctx.col('payments').where(kind.link, '==', document.id))).docs.map(rowOf) : [];
  const byReference = (a, b) => (a.reference < b.reference ? -1 : 1);
  const embedded = linked.filter((row) => row.journal_entry_id === original.id).sort(byReference);

  if (document.status === 'VOIDED') {
    if (!original.reversed_by_entry_id) {
      refuse(`Document is marked VOIDED but journal entry ${original.reference} has no reversal`, '23514');
    }
    const reversal = await readRow(ctx, 'journal_entries', original.reversed_by_entry_id);
    return { document: documentRow(document), ...voidResult(original, reversal), affected_payments: embedded };
  }
  if (original.reversed_by_entry_id) {
    refuse(`Journal entry ${original.reference} has already been reversed while the document is still POSTED`, '23514');
  }
  const blocking = linked.filter((row) => row.journal_entry_id !== original.id
    && row.doc_status === 'POSTED' && row.status === 'COMPLETED').length;
  if (blocking > 0) {
    refuse(`Document has ${blocking} separately posted settlement(s); reverse those first`);
  }

  const reversal = writeEntry(reversalOf(original, today(ctx.business.timezone)));
  tx.update(ctx.col('journal_entries').doc(original.id), { reversed_by_entry_id: reversal.id });
  tx.update(ctx.col(kind.collection).doc(document.id), { status: 'VOIDED' });
  for (const row of embedded) tx.update(ctx.col('payments').doc(row.id), { doc_status: 'VOIDED' });
  return {
    document: documentRow({ ...document, status: 'VOIDED' }),
    ...voidResult({ ...original, reversed_by_entry_id: reversal.id }, reversal),
    affected_payments: embedded.map((row) => ({ ...row, doc_status: 'VOIDED' })),
  };
}

export async function voidPayment(tx, db, caller, args) {
  const ctx = await openForWriting(tx, db, caller, args.p_business_id);
  const missing = 'Payment not found in this business';
  const payment = await readRow(ctx, 'payments', docId(args.p_payment_id, missing));
  if (!payment) refuse(missing);
  const writeEntry = await openJournal(ctx);
  const original = await readRow(ctx, 'journal_entries', payment.journal_entry_id);
  if (!original) refuse(`The journal entry for payment ${payment.reference} is missing`, '23514');
  if (original.source_type !== 'PAYMENT' || original.source_id !== payment.id) {
    if (['SALE', 'PURCHASE', 'EXPENSE'].includes(original.source_type)) {
      refuse(`Settlement ${payment.reference} is part of its document's journal entry (${original.source_type}); `
        + 'void the document instead', '23514');
    }
    refuse(`Journal entry ${original.reference} does not belong to payment ${payment.reference} (source mismatch)`, '23514');
  }
  const document = payment.linked_sale_id
    ? await readRow(ctx, 'sales', payment.linked_sale_id)
    : await readRow(ctx, 'purchases', payment.linked_purchase_id);

  if (payment.doc_status === 'VOIDED') {
    if (!original.reversed_by_entry_id) {
      refuse(`Payment ${payment.reference} is marked VOIDED but journal entry ${original.reference} has no reversal`, '23514');
    }
    const reversal = await readRow(ctx, 'journal_entries', original.reversed_by_entry_id);
    return { payment, document: documentRow(document), ...voidResult(original, reversal) };
  }
  if (original.reversed_by_entry_id) {
    refuse(`Journal entry ${original.reference} has already been reversed while payment ${payment.reference} is still POSTED`, '23514');
  }

  const reversal = writeEntry(reversalOf(original, today(ctx.business.timezone)));
  tx.update(ctx.col('journal_entries').doc(original.id), { reversed_by_entry_id: reversal.id });
  tx.update(ctx.col('payments').doc(payment.id), { doc_status: 'VOIDED' });
  return {
    payment: { ...payment, doc_status: 'VOIDED' },
    document: documentRow(document),
    ...voidResult({ ...original, reversed_by_entry_id: reversal.id }, reversal),
  };
}

