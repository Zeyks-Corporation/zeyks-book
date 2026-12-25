#!/usr/bin/env node
/**
 * The books API against a real Firestore, kept on this computer.
 *
 *   npm run test:books
 *
 * It covers what reading the code cannot: the same bill sent twice, two devices
 * saving at the same moment, and an answer that got lost on the way. The
 * emulator holds made-up data and is thrown away; no real account is touched.
 */

import assert from 'node:assert/strict';

if (!process.env.FIRESTORE_EMULATOR_HOST || !process.env.FIREBASE_AUTH_EMULATOR_HOST) {
  console.error('Run this with `npm run test:books`, which starts the emulator first.');
  process.exit(1);
}
delete process.env.VERCEL;
process.env.FIREBASE_PROJECT_ID = 'demo-zeyks';

const { firestore } = await import('../server/firebaseAdmin.js');
const { answerBooks } = await import('../server/books/handler.js');

const db = firestore();
const signUp = await fetch(`http://${process.env.FIREBASE_AUTH_EMULATOR_HOST}/identitytoolkit.googleapis.com/v1/accounts:signUp?key=demo`, {
  method: 'POST', headers: { 'Content-Type': 'application/json' },
  body: JSON.stringify({ email: `shop-${Date.now()}@example.com`, password: 'emulator-only', returnSecureToken: true }),
}).then((response) => response.json());

const ask = async (op) => {
  const { status, body } = await answerBooks(`Bearer ${signUp.idToken}`, { ops: [op] });
  assert.equal(status, 200, JSON.stringify(body));
  return body.results[0];
};
const rpc = async (name, args = {}) => {
  const { data, error } = await ask({ kind: 'rpc', name, args });
  if (error) throw new Error(error.message);
  return data;
};
const rows = async (table) => (await ask({ kind: 'select', table, filters: [['business_id', 'eq', business]] })).data;

await rpc('claim_profile');
await db.collection('profiles').doc(signUp.localId).update({ role: 'premium' });
const made = await rpc('create_business', { p_business_name: 'Test Shop', p_owner_name: 'Tester', p_vat_registered: true });
const business = typeof made === 'string' ? made : made.id ?? made.business?.id ?? made.business_id;

const today = new Intl.DateTimeFormat('en-CA', { timeZone: 'Asia/Kathmandu' }).format(new Date());
const bill = (who, key, amount = 100) => ({
  p_business_id: business, [`p_${who}_name`]: 'Ram Traders', p_date: today,
  p_subtotal: amount, p_discount_total: 0, p_tax_amount: 0, p_total_amount: amount, p_upfront_paid: 40,
  p_payment_method: 'CASH', p_payment_terms_days: 0, p_idempotency_key: key,
  p_items: [{ line_no: 1, description: 'Rice', quantity: 1, unit_price: amount, discount: 0, total: amount }],
});

let passed = 0;
const test = async (name, body) => { await body(); passed += 1; console.log(`ok    ${name}`); };

for (const [action, who, table, field] of [
  ['post_sale', 'customer', 'sales', 'sale'], ['post_purchase', 'supplier', 'purchases', 'purchase'],
]) {
  await test(`${action}: saving twice records it once`, async () => {
    const first = await rpc(action, bill(who, 'key-1'));
    const again = await rpc(action, bill(who, 'key-1'));
    assert.equal(again[field].id, first[field].id);
    assert.deepEqual(again.payment?.id, first.payment?.id);
    assert.equal(again.journal_lines.length, first.journal_lines.length);
    assert.equal((await rows(table)).length, 1);
    assert.equal((await rows('payments')).filter((row) => row[`linked_${field}_id`] === first[field].id).length, 1);
  });
  await test(`${action}: two presses at the same moment record it once`, async () => {
    const both = await Promise.all([rpc(action, bill(who, 'key-2')), rpc(action, bill(who, 'key-2'))]);
    assert.equal(both[0][field].id, both[1][field].id);
    assert.equal((await rows(table)).length, 2);
  });
  await test(`${action}: two devices get two different numbers`, async () => {
    await Promise.all([rpc(action, bill(who, 'phone')), rpc(action, bill(who, 'laptop'))]);
    const saved = await rows(table);
    const numbers = saved.map((row) => row.invoice_number ?? row.reference_number);
    assert.equal(saved.length, 4);
    assert.equal(new Set(numbers).size, 4, numbers.join(', '));
  });
  await test(`${action}: a used key cannot carry a different bill`, async () => {
    await assert.rejects(rpc(action, bill(who, 'key-1', 250)), /already used/);
  });
}

await test('every entry still balances', async () => {
  const total = (await rows('journal_lines')).reduce((sum, line) => sum + Math.round(line.debit * 100) - Math.round(line.credit * 100), 0);
  assert.equal(total, 0);
});

console.log(`\n${passed} passed`);
process.exit(0);
