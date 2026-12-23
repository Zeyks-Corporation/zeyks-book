/**
 * Exact decimal arithmetic for money.
 *
 * Binary floats cannot hold 0.1, so every product and quotient is worked out on
 * integers and rounded once, half away from zero — the rule Postgres `numeric`
 * uses. A rounded amount is an integer number of paisa ("cents" below), which a
 * double holds exactly up to the largest amount the books accept.
 */

import { BookError } from './errors.js';

export const MAX_CENTS = 99_999_999_999_999; // 999,999,999,999.99

const abs = (n) => (n < 0n ? -n : n);
const pow10 = (n) => 10n ** BigInt(n);

function divideRounded(numerator, denominator) {
  const negative = (numerator < 0n) !== (denominator < 0n);
  const a = abs(numerator);
  const b = abs(denominator);
  const rounded = (a * 2n + b) / (b * 2n);
  return negative ? -rounded : rounded;
}

function toCents(value) {
  if (abs(value) > BigInt(MAX_CENTS)) {
    throw new BookError('Amount is too large', '22003');
  }
  return Number(value);
}

export class Decimal {
  constructor(units, scale) {
    this.units = units;
    this.scale = scale;
  }

  /** null for a missing value; throws for anything that is not a plain number. */
  static parse(value) {
    if (value === null || value === undefined) return null;
    const text = typeof value === 'number' || typeof value === 'string' ? String(value).trim() : '';
    const match = /^(-?)(\d{1,20})(?:\.(\d{1,20}))?$/.exec(text);
    if (!match) throw new BookError('Enter a valid number', '22P02');
    const fraction = match[3] ?? '';
    const units = BigInt(match[2] + fraction);
    return new Decimal(match[1] ? -units : units, fraction.length);
  }

  static ofCents(cents) { return new Decimal(BigInt(cents), 2); }

  align(other) {
    const scale = Math.max(this.scale, other.scale);
    return [this.units * pow10(scale - this.scale), other.units * pow10(scale - other.scale), scale];
  }

  plus(other) { const [a, b, s] = this.align(other); return new Decimal(a + b, s); }
  minus(other) { const [a, b, s] = this.align(other); return new Decimal(a - b, s); }
  times(other) { return new Decimal(this.units * other.units, this.scale + other.scale); }

  compare(other) { const [a, b] = this.align(other); return a < b ? -1 : a > b ? 1 : 0; }
  equals(other) { return this.compare(other) === 0; }
  isNegative() { return this.units < 0n; }
  isPositive() { return this.units > 0n; }

  /** Round to paisa. */
  cents() { return toCents(divideRounded(this.units * 100n, pow10(this.scale))); }

  /** Whether the value already has at most two decimals and fits the ledger. */
  isMoney() {
    return (this.units * 100n) % pow10(this.scale) === 0n
      && abs(this.units * 100n) / pow10(this.scale) <= BigInt(MAX_CENTS);
  }

  /** this × numerator ÷ denominator, rounded to paisa once. */
  ratioCents(numerator, denominator) {
    const top = this.units * numerator.units * 100n * pow10(denominator.scale);
    const bottom = denominator.units * pow10(this.scale + numerator.scale);
    return toCents(divideRounded(top, bottom));
  }
}

const HUNDRED = new Decimal(100n, 0);

/** Tax added on top of a net amount. */
export const taxOnNet = (amountCents, rate) => Decimal.ofCents(amountCents).ratioCents(rate, HUNDRED);

/** Tax already inside a gross amount. */
export const taxInsideGross = (grossCents, rate) =>
  grossCents - Decimal.ofCents(grossCents).ratioCents(HUNDRED, HUNDRED.plus(rate));

/** Paisa back to the rupee number stored in a row. */
export const rupees = (cents) => cents / 100;
/** A stored rupee number as paisa. */
export const centsOf = (value) => Math.round(Number(value ?? 0) * 100);
/** Two fixed decimals, for a message a person reads. */
export const show = (cents) => (cents / 100).toFixed(2);
