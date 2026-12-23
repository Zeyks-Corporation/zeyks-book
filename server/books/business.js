/** Accounts of people and businesses: the first sign-in, a new business, its chart. */

import { refuse } from './errors.js';
import { Decimal, rupees } from './decimal.js';
import {
  PAID_ROLES, businessRef, docId, membershipRef, newId, nowIso, openForWriting, profileRef, text, wholeNumber,
} from './core.js';

const CHART = [
  ['1010', 'Cash in hand', 'ASSET', 'Notes and coins on the premises', true],
  ['1020', 'Bank account', 'ASSET', 'Current or operating bank account', true],
  ['1030', 'Accounts receivable', 'ASSET', 'Money customers still owe you', true],
  ['1040', 'eSewa wallet', 'ASSET', 'eSewa settlement balance', true],
  ['1050', 'Khalti wallet', 'ASSET', 'Khalti settlement balance', true],
  ['1060', 'Inventory', 'ASSET', 'Stock bought but not yet sold', true],
  ['1070', 'VAT receivable (input tax)', 'ASSET', 'VAT paid on purchases, reclaimable', true],
  ['2010', 'Accounts payable', 'LIABILITY', 'Money you owe suppliers', true],
  ['2020', 'VAT payable (output tax)', 'LIABILITY', 'VAT collected on sales, owed to the IRD', true],
  ['3010', "Owner's capital", 'EQUITY', 'Money the owner put into the business', true],
  ['3020', 'Retained earnings', 'EQUITY', 'Profit carried forward from earlier years', true],
  ['4010', 'Sales revenue', 'REVENUE', 'Income from goods and services, net of VAT', true],
  ['4020', 'Other income', 'REVENUE', 'Interest, rebates and one-off receipts', false],
  ['5010', 'Cost of goods sold', 'EXPENSE', 'What the goods you sold cost you', true],
  ['5020', 'Office and general', 'EXPENSE', 'Stationery, tea, printing, sundries', false],
  ['5030', 'Utilities and internet', 'EXPENSE', 'Electricity, water, broadband', false],
  ['5040', 'Rent', 'EXPENSE', 'Shop, office or warehouse rent', false],
  ['5050', 'Transport and freight', 'EXPENSE', 'Delivery, courier and vehicle costs', false],
  ['5060', 'Salaries and wages', 'EXPENSE', 'Staff pay and allowances', false],
  ['5070', 'Bank and gateway charges', 'EXPENSE', 'Bank fees, eSewa and Khalti commission', false],
  ['5080', 'Other expenses', 'EXPENSE', 'Anything that does not fit elsewhere', false],
];

/**
 * Create the caller's profile on their first sign-in. It starts locked: a plan
 * and staff access are granted by editing the document in the Firebase console.
 *
 * A person whose Firebase account was deleted and made again gets a new id. When
 * Google has verified the address, their plan and memberships move to the new id
 * and the old profile is kept as an archived row.
 */
export async function claimProfile(tx, db, caller) {
  const ref = profileRef(db, caller.id);
  if ((await tx.get(ref)).exists) return caller.id;
  if (!caller.email) refuse('The signed-in account has no email address to claim with.');

  const earlier = caller.emailVerified
    ? (await tx.get(db.collection('profiles').where('email', '==', caller.email))).docs : [];
  const memberships = [];
  for (const old of earlier) {
    const found = await tx.get(db.collection('business_memberships').where('user_id', '==', old.id));
    memberships.push(...found.docs);
  }
  const rank = (role) => ['premium', 'plus'].indexOf(role) >>> 0;
  const best = earlier.map((snap) => snap.data())
    .sort((a, b) => rank(a.role) - rank(b.role) || (a.created_at < b.created_at ? -1 : 1))[0];

  tx.create(ref, {
    email: caller.email,
    full_name: caller.name || best?.full_name || '',
    role: PAID_ROLES.includes(best?.role) ? best.role : 'user',
    is_staff: best?.is_staff === true,
    archived_at: null,
    created_at: nowIso(),
  });
  for (const snap of memberships) {
    const row = snap.data();
    tx.set(membershipRef(db, row.business_id, caller.id), { ...row, user_id: caller.id });
    tx.delete(snap.ref);
  }
  for (const old of earlier) tx.update(old.ref, { archived_at: old.get('archived_at') ?? nowIso(), is_staff: false });
  return caller.id;
}

const ROLES = ['user', ...PAID_ROLES];

/** Refuse unless this profile, freshly read, belongs to staff. */
export function requireStaff(profile) {
  if (!profile.exists || profile.get('is_staff') !== true || profile.get('archived_at')) {
    refuse('Only staff can do this', '42501');
  }
}

/**
 * Staff give, change or take away a customer's plan.
 *
 * Staff access itself is not grantable here: `is_staff` is only ever set in the
 * Firebase console, so one staff account can never create another. Each change
 * leaves a row in `role_changes` saying who did it.
 */
export async function setUserRole(tx, db, caller, args) {
  const staff = await tx.get(profileRef(db, caller.id));
  requireStaff(staff);
  const role = args.p_role;
  if (!ROLES.includes(role)) refuse('Choose Starter, Plus or Premium');
  const missing = 'That user could not be found';
  const ref = profileRef(db, docId(args.p_user_id, missing));
  const target = await tx.get(ref);
  if (!target.exists || target.get('archived_at')) refuse(missing);
  const before = target.get('role');
  if (before === role) return { id: ref.id, role };
  tx.update(ref, { role });
  tx.create(db.collection('role_changes').doc(newId()), {
    user_id: ref.id, email: target.get('email'), from: before, to: role,
    changed_by: caller.id, changed_by_email: staff.get('email'), changed_at: nowIso(),
  });
  return { id: ref.id, role };
}

/* -------------------------------- settings ------------------------------- */

const trimmed = (value) => text(value);
const flag = (value) => (typeof value === 'boolean' ? value : refuse('Choose yes or no for this setting'));

/** Every setting an owner may change, and what a valid value looks like. */
export const SETTINGS = {
  business_name: (value) => trimmed(value) || refuse('Business name is required'),
  owner_name: trimmed,
  email: trimmed,
  phone: trimmed,
  pan_number: (value) => {
    const pan = trimmed(value);
    return pan === '' || /^\d{9}$/.test(pan) ? pan : refuse('PAN must be exactly 9 digits', '23514');
  },
  address: trimmed,
  city: trimmed,
  currency_symbol: (value) => (['NPR', 'रू'].includes(value) ? value : refuse('Currency symbol must be NPR or रू', '23514')),
  fiscal_year_start_month: (value) => wholeNumber(value, 1, 12, 'Fiscal year must start in a month from 1 to 12'),
  vat_registered: flag,
  vat_rate: (value) => {
    const rate = Decimal.parse(value);
    if (!rate || rate.isNegative() || rate.cents() > 10_000) refuse('VAT rate must be between 0 and 100', '23514');
    return rupees(rate.cents());
  },
  track_inventory: flag,
};

const DEFAULTS = {
  owner_name: '', email: '', phone: '', pan_number: '', address: '', city: '',
  currency_symbol: 'NPR', fiscal_year_start_month: 4, vat_registered: false, vat_rate: 13, track_inventory: false,
};

export async function createBusiness(tx, db, caller, args) {
  const profile = await tx.get(profileRef(db, caller.id));
  const role = profile.exists ? profile.get('role') : null;
  if (!PAID_ROLES.includes(role)) refuse('Assign Plus or Premium before creating a business', '42501');

  const settings = {};
  for (const [name, read] of Object.entries(SETTINGS)) {
    settings[name] = read(args[`p_${name}`] ?? DEFAULTS[name]);
  }
  if (role === 'plus') {
    const mine = await tx.get(db.collection('business_memberships').where('user_id', '==', caller.id));
    if (mine.docs.some((snap) => snap.get('role') === 'OWNER')) {
      refuse('Plus includes one business. Premium is required for another.', '42501');
    }
  }

  const id = newId();
  const created = nowIso();
  const business = {
    ...settings, created_by: caller.id, currency: 'NPR', timezone: 'Asia/Kathmandu', created_at: created,
  };
  const ref = businessRef(db, id);
  tx.create(ref, business);
  tx.create(membershipRef(db, id, caller.id), {
    business_id: id, user_id: caller.id, role: 'OWNER', created_at: created,
  });
  for (const [code, name, type, description, system] of CHART) {
    tx.create(ref.collection('accounts').doc(code), {
      business_id: id, code, name, type, description,
      is_active: true, system_account: system, created_at: created,
    });
  }
  return { id, ...business };
}

export async function setTrackInventory(tx, db, caller, args) {
  const profile = await tx.get(profileRef(db, caller.id));
  if (!profile.exists || profile.get('role') !== 'premium') refuse('Premium is required', '42501');
  const ctx = await openForWriting(tx, db, caller, args.p_business_id);
  const membership = await tx.get(membershipRef(db, ctx.business.id, caller.id));
  if (membership.get('role') !== 'OWNER') refuse('Only the owner can change inventory settings', '42501');
  tx.update(ctx.ref, { track_inventory: args.p_track_inventory === true });
  return null;
}
