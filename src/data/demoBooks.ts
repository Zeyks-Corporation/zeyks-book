import type {
  Account, BusinessProfile, Customer, Expense, JournalEntry, Payment, PaymentMethod, Purchase, Sale, Supplier,
} from '../types';
import { AccountingEngine, ACCOUNT_CODES } from '../services/accountingEngine';
import type { EntryResult } from '../services/accountingEngine';
import {
  AccountLookup, buildExpenseEntry, buildPaymentEntry, buildPurchaseEntry, buildSaleEntry, statusFor,
} from '../services/posting';
import { addDays, adToBs } from '../lib/nepaliDate';
import { round2 } from '../lib/money';

/*
 * The demo's sample books: about five months of an invented hardware wholesaler.
 *
 * Only the documents are written here. Their journal entries come from the same
 * posting rules real books use, so every screen agrees with every other. Dates
 * count back from today, so the demo never goes stale.
 */

const BIZ = 'biz_demo';
const BY = 'demo_user';
const VAT = 0.13;

const party = (id: string, name: string, address: string, phone: string, panNumber: string) =>
  ({ id, businessId: BIZ, name, email: '', phone, address, panNumber, createdAt: '2026-04-14T00:00:00Z' });

export const demoCustomers: Customer[] = [
  party('cust_1', 'Apex Hardware & Supplies', 'Kathmandu', '9841223344', '601234567'),
  party('cust_2', 'Pokhara Departmental Store', 'Pokhara', '9801122334', '602345678'),
  party('cust_3', 'Janakpur Nirman Sewa', 'Janakpur', '9854011223', '605678901'),
  party('cust_4', 'Bhaktapur Home Centre', 'Bhaktapur', '9841556677', '606789012'),
  party('cust_5', 'Chitwan Builders Mart', 'Bharatpur', '9855066778', '607890123'),
];

export const demoSuppliers: Supplier[] = [
  party('supp_1', 'Lumbini Commercial Importers', 'Birgunj', '9851234567', '603456789'),
  party('supp_2', 'Valley Paper & Stationers', 'Lalitpur', '9841998877', '604567890'),
  party('supp_3', 'Biratnagar Tools & Fittings', 'Biratnagar', '9852033445', '608901234'),
];

/** [days ago, party, item, quantity, unit price, paid after this many days (null: not yet), method] */
type Row = [number, number, string, number, number, number | null, PaymentMethod];

const SALES: Row[] = [
  [157, 1, 'Hand tool sets', 24, 3850, 21, 'BANK'], [153, 4, 'Door locks and hinges', 60, 940, 0, 'CASH'],
  [149, 2, 'Kitchen fittings', 32, 2480, 26, 'BANK'], [144, 3, 'GI wire and mesh rolls', 28, 3260, 19, 'BANK'],
  [139, 5, 'Paint brushes and rollers', 110, 415, 0, 'ESEWA'], [135, 1, 'Power drill machines', 14, 7900, 24, 'BANK'],
  [130, 4, 'Bathroom fittings', 36, 2650, 17, 'KHALTI'], [126, 2, 'LED panel lights', 90, 1120, 28, 'BANK'],
  [121, 3, 'Water pump sets', 9, 14200, 22, 'BANK'], [117, 5, 'Door locks and hinges', 75, 960, 0, 'CASH'],
  [112, 1, 'Hand tool sets', 30, 3900, 25, 'BANK'], [108, 4, 'PVC pipes and joints', 140, 680, 14, 'ESEWA'],
  [103, 2, 'Kitchen fittings', 45, 2520, 23, 'BANK'], [98, 3, 'GI wire and mesh rolls', 34, 3310, 27, 'BANK'],
  [94, 5, 'LED panel lights', 85, 1140, 0, 'BANK'], [89, 1, 'Power drill machines', 18, 7950, 20, 'BANK'],
  [85, 4, 'Paint and primer', 52, 2150, 16, 'KHALTI'], [80, 2, 'Bathroom fittings', 48, 2700, 25, 'BANK'],
  [75, 3, 'Water pump sets', 11, 14300, 29, 'BANK'], [71, 5, 'Door locks and hinges', 96, 980, 0, 'CASH'],
  [66, 1, 'Hand tool sets', 38, 3950, 22, 'BANK'], [62, 4, 'LED panel lights', 120, 1150, 18, 'ESEWA'],
  [57, 2, 'Kitchen fittings', 54, 2560, 24, 'BANK'], [52, 3, 'PVC pipes and joints', 210, 700, 21, 'BANK'],
  [48, 5, 'Paint and primer', 60, 2180, 0, 'BANK'], [43, 1, 'Power drill machines', 22, 8050, 26, 'BANK'],
  [39, 4, 'Bathroom fittings', 55, 2740, 15, 'KHALTI'], [34, 2, 'LED panel lights', 135, 1160, 23, 'BANK'],
  [30, 3, 'Water pump sets', 12, 14400, null, 'BANK'], [25, 5, 'Hand tool sets', 36, 3980, 12, 'BANK'],
  [21, 1, 'GI wire and mesh rolls', 48, 3380, null, 'BANK'], [16, 4, 'Door locks and hinges', 130, 990, 0, 'ESEWA'],
  [12, 2, 'Kitchen fittings', 58, 2600, null, 'BANK'], [7, 5, 'Paint and primer', 66, 2210, 2, 'BANK'],
  [3, 3, 'PVC pipes and joints', 190, 720, null, 'BANK'], [1, 1, 'Power drill machines', 16, 8100, null, 'BANK'],
];

const PURCHASES: Row[] = [
  [160, 1, 'Tools and fittings, mixed stock', 210, 1450, 24, 'BANK'], [147, 3, 'Pipes, wire and mesh', 168, 1180, 27, 'BANK'],
  [133, 1, 'Drill machines and pumps', 39, 5900, 25, 'BANK'], [120, 2, 'Packing and carton stock', 364, 210, 12, 'BANK'],
  [115, 3, 'Bathroom and kitchen fittings', 154, 1640, 28, 'BANK'], [101, 1, 'LED lights and fixtures', 294, 790, 26, 'BANK'],
  [87, 3, 'Tools and fittings, mixed stock', 196, 1520, 24, 'BANK'], [73, 1, 'Drill machines and pumps', 48, 6050, 27, 'BANK'],
  [59, 3, 'Pipes, wire and mesh', 231, 1210, 25, 'BANK'], [45, 1, 'Bathroom and kitchen fittings', 175, 1680, 28, 'BANK'],
  [31, 3, 'LED lights and fixtures', 322, 810, 26, 'BANK'], [18, 1, 'Drill machines and pumps', 42, 6100, null, 'BANK'],
  [9, 2, 'Packing and carton stock', 336, 215, null, 'BANK'],
];

/** The share of the net price that the goods themselves cost. */
const COST_SHARE = 0.66;

/** Paid every 30 days, the last time a few days ago: [account, name, what for, amount, method, days after] */
const MONTHLY: [string, string, string, number, PaymentMethod, number][] = [
  ['5040', 'Rent', 'Shop and store rent', 35000, 'BANK', 0],
  ['5060', 'Salaries and wages', 'Staff salaries', 62000, 'BANK', 1],
  ['5030', 'Utilities and internet', 'Electricity and internet', 6400, 'CASH', 2],
  ['5050', 'Transport and freight', 'Delivery to customers', 11800, 'CASH', 3],
];

export interface DemoBooks {
  sales: Sale[]; purchases: Purchase[]; expenses: Expense[]; payments: Payment[]; journalEntries: JournalEntry[];
}

export function buildDemoBooks(business: BusinessProfile, accounts: Account[], today: string): DemoBooks {
  const lookup = new AccountLookup(accounts);
  const ref = (kind: string, date: string, n: number) => `${kind}-${adToBs(date).year}-${String(n).padStart(4, '0')}`;
  const stamp = (date: string) => `${date}T05:00:00Z`;
  const payments: Payment[] = [];

  const document = (row: Row, id: string, kind: 'sale' | 'purchase') => {
    const [daysAgo, who, description, quantity, unitPrice, paidAfter, paymentMethod] = row;
    const date = addDays(today, -daysAgo);
    const subtotal = round2(quantity * unitPrice);
    const taxAmount = round2(subtotal * VAT);
    const totalAmount = round2(subtotal + taxAmount);
    const other = (kind === 'sale' ? demoCustomers : demoSuppliers)[who - 1]!;
    if (paidAfter !== null) {
      const paidOn = addDays(date, paidAfter);
      payments.push({
        id: `pay_${id}`, businessId: BIZ, reference: '', paymentType: kind === 'sale' ? 'INCOMING' : 'OUTGOING',
        ...(kind === 'sale' ? { linkedSaleId: id } : { linkedPurchaseId: id }),
        partyId: other.id, partyName: other.name, amount: totalAmount, paymentMethod, date: paidOn,
        status: 'COMPLETED', docStatus: 'POSTED', createdAt: stamp(paidOn), createdBy: BY,
      });
    }
    const paidAmount = paidAfter === null ? 0 : totalAmount;
    return {
      party: other,
      fields: {
        id, businessId: BIZ, date, dueDate: addDays(date, 30), paymentTermsDays: 30,
        subtotal, discountTotal: 0, taxAmount, totalAmount, paidAmount, postingSnapshot: { upfrontPaid: 0 },
        paymentStatus: statusFor(totalAmount, paidAmount), paymentMethod, status: 'POSTED' as const,
        createdAt: stamp(date), createdBy: BY,
        items: [{ id: `${id}_1`, description, quantity, unitPrice, discount: 0, total: subtotal }],
      },
    };
  };

  const sales: Sale[] = SALES.map((row, i) => {
    const { party: customer, fields } = document(row, `sale_${i + 1}`, 'sale');
    return {
      ...fields, invoiceNumber: ref('INV', fields.date, i + 118), customerId: customer.id, customerName: customer.name,
      costOfGoods: round2(fields.subtotal * COST_SHARE),
    };
  });
  const purchases: Purchase[] = PURCHASES.map((row, i) => {
    const { party: supplier, fields } = document(row, `pur_${i + 1}`, 'purchase');
    return { ...fields, referenceNumber: ref('BIL', fields.date, i + 61), supplierId: supplier.id, supplierName: supplier.name };
  });
  const expenses: Expense[] = [155, 125, 95, 65, 35, 5].flatMap((daysAgo, month) =>
    MONTHLY.map(([code, categoryName, description, amount, paymentMethod, later], i) => {
      const date = addDays(today, later - daysAgo);
      const n = month * MONTHLY.length + i + 1;
      return {
        id: `exp_${n}`, businessId: BIZ, reference: ref('EXP', date, n), date,
        accountId: lookup.require(code).id, categoryName, description, amount, taxAmount: 0, totalAmount: amount,
        paymentMethod, status: 'POSTED' as const, createdAt: stamp(date), createdBy: BY,
      };
    }));

  payments.sort((a, b) => a.date.localeCompare(b.date));
  payments.forEach((payment, i) => {
    payment.reference = ref(payment.paymentType === 'INCOMING' ? 'RCT' : 'PMT', payment.date, i + 80);
  });

  const journalEntries: JournalEntry[] = [];
  const post = (document: { journalEntryId?: string } | null, result: EntryResult) => {
    if (!result.success) throw new Error(`Sample books: ${result.error}`);
    journalEntries.push(result.entry);
    if (document) document.journalEntryId = result.entry.id;
  };
  const opening = (code: string, debit: number, credit: number) => {
    const account = lookup.require(code);
    return { accountId: account.id, accountName: account.name, accountType: account.type, debit, credit };
  };
  post(null, AccountingEngine.createJournalEntry({
    businessId: BIZ, transactionDate: addDays(today, -165), sequence: 1, description: 'Opening balances',
    reference: 'OPENING', sourceType: 'OPENING', createdBy: BY,
    lines: [
      opening(ACCOUNT_CODES.CASH, 45000, 0), opening(ACCOUNT_CODES.BANK, 950000, 0),
      opening(ACCOUNT_CODES.INVENTORY, 380000, 0), opening(ACCOUNT_CODES.CAPITAL, 0, 1375000),
    ],
  }));
  const documents: { date: string; build: (sequence: number) => void }[] = [
    ...purchases.map((row) => ({ date: row.date, build: (n: number) => post(row, buildPurchaseEntry(row, lookup, business, n)) })),
    ...sales.map((row) => ({ date: row.date, build: (n: number) => post(row, buildSaleEntry(row, lookup, business, n)) })),
    ...expenses.map((row) => ({ date: row.date, build: (n: number) => post(row, buildExpenseEntry(row, lookup, n)) })),
    ...payments.map((row) => ({ date: row.date, build: (n: number) => post(row, buildPaymentEntry(row, lookup, n)) })),
  ];
  documents.sort((a, b) => a.date.localeCompare(b.date)).forEach((row, i) => row.build(i + 2));

  // Newest first, the order the app keeps its registers in.
  const newest = <T extends { date: string }>(rows: T[]) => [...rows].sort((a, b) => b.date.localeCompare(a.date));
  return {
    sales: newest(sales), purchases: newest(purchases), expenses: newest(expenses), payments: newest(payments), journalEntries,
  };
}
