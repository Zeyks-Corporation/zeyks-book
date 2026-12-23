/**
 * Who visits the site: recorded once per page opened, read only by staff.
 *
 *   site_days/{date}            visitors and page views of one day; no address
 *   site_visits/{date}_{hash}   one address on one day; removed after 30 days
 *   networks/{prefix}           internet provider of a block of addresses
 *
 * The site sits behind Cloudflare, so the address Vercel sees is Cloudflare's and
 * the visitor's own is in `cf-connecting-ip`. That header is believed only when
 * the caller really is Cloudflare; anybody can send it to Vercel directly. The provider is looked up at RIPE, the public
 * internet registry, with the last part of the address removed.
 */

import { createHash } from 'node:crypto';
import { BlockList, isIP } from 'node:net';
import { FieldPath, FieldValue, Timestamp } from 'firebase-admin/firestore';
import { requireStaff } from './books/business.js';
import { nowIso, today } from './books/core.js';
import { firebaseConfigured, firestore } from './firebaseAdmin.js';

const DAY_MS = 86_400_000;
const KEEP_DAYS = 30;
const PAGE_ROWS = 50;
// A script must not be able to run up the database bill through a public route.
const MAX_VIEWS_PER_ADDRESS = 500;
const MAX_ADDRESSES_PER_DAY = 10_000;
const BOTS = /bot|crawl|spider|slurp|preview|headless|lighthouse|monitor|curl|wget|python/i;

const PRIVATE = /^(10\.|127\.|0\.|169\.254\.|192\.168\.|172\.(1[6-9]|2\d|3[01])\.|100\.(6[4-9]|[7-9]\d|1[01]\d|12[0-7])\.|::1?$|f[cd]|fe[89ab])/i;

// https://www.cloudflare.com/ips/
const CLOUDFLARE = new BlockList();
for (const range of [
  '173.245.48.0/20', '103.21.244.0/22', '103.22.200.0/22', '103.31.4.0/22',
  '141.101.64.0/18', '108.162.192.0/18', '190.93.240.0/20', '188.114.96.0/20',
  '197.234.240.0/22', '198.41.128.0/17', '162.158.0.0/15', '104.16.0.0/13',
  '104.24.0.0/14', '172.64.0.0/13', '131.0.72.0/22', '2400:cb00::/32',
  '2606:4700::/32', '2803:f800::/32', '2405:b500::/32', '2405:8100::/32',
  '2a06:98c0::/29', '2c0f:f248::/32',
]) {
  const [address, bits] = range.split('/');
  CLOUDFLARE.addSubnet(address, Number(bits), isIP(address) === 4 ? 'ipv4' : 'ipv6');
}

const cleanAddress = (raw) => {
  const ip = (typeof raw === 'string' ? raw.split(',')[0].trim() : '').replace(/^::ffff:(?=\d+\.)/i, '');
  return isIP(ip) && !PRIVATE.test(ip) ? ip.toLowerCase() : null;
};
const isCloudflare = (ip) => ip !== null && CLOUDFLARE.check(ip, isIP(ip) === 4 ? 'ipv4' : 'ipv6');

/** The visitor's public address, or null when there is none to speak of. */
export function publicAddress(headers) {
  const caller = cleanAddress(headers?.['x-forwarded-for']);
  return isCloudflare(caller) ? cleanAddress(headers['cf-connecting-ip']) : caller;
}

/** Where the address roughly is. Behind Cloudflare, Vercel's guess is Cloudflare's own location. */
export function placeOf(headers) {
  const by = isCloudflare(cleanAddress(headers?.['x-forwarded-for'])) ? 'cf-ip' : 'x-vercel-ip-';
  const country = headerText(headers?.[`${by}country`]);
  return {
    city: headerText(headers?.[`${by}city`]),
    country: /^[A-Z]{2}$/.test(country ?? '') && country !== 'XX' ? country : null,
  };
}

/** The block an address belongs to: enough to find its provider, not the person. */
export function networkOf(ip) {
  if (isIP(ip) === 4) return `${ip.split('.').slice(0, 3).join('.')}.0`;
  const [head, tail] = ip.split('::');
  const groups = head ? head.split(':') : [];
  if (tail !== undefined) while (groups.length < 3) groups.push('0');
  return `${groups.slice(0, 3).map((group) => group || '0').join(':')}::`;
}

/** 'WLINK-NEPAL-AS-AP - WorldLink Communications Pvt Ltd' → the readable half. */
export function providerName(holder) {
  if (typeof holder !== 'string') return null;
  const at = holder.indexOf(' - ');
  return (at < 0 ? holder : holder.slice(at + 3)).replace(/[\s,]+$/, '').slice(0, 80) || null;
}

const cleanPage = (page) => (typeof page === 'string' && /^\/[a-z0-9/-]{0,60}$/.test(page) ? page : '/');

function headerText(value) {
  if (typeof value !== 'string' || !value) return null;
  try { return decodeURIComponent(value).slice(0, 80); } catch { return value.slice(0, 80); }
}

export async function recordVisit(headers, page) {
  const ip = publicAddress(headers);
  if (!ip || !firebaseConfigured() || BOTS.test(headers['user-agent'] ?? 'bot')) return false;
  const db = firestore();
  const date = today();
  const at = nowIso();
  const dayRef = db.collection('site_days').doc(date);
  const visitRef = db.collection('site_visits')
    .doc(`${date}_${createHash('sha256').update(ip).digest('hex').slice(0, 32)}`);
  const [day, visit] = await db.getAll(dayRef, visitRef);
  if (visit.exists ? visit.get('views') >= MAX_VIEWS_PER_ADDRESS
    : day.exists && day.get('visitors') >= MAX_ADDRESSES_PER_DAY) return false;

  // Increments, not a transaction: visitors arriving together share the day's
  // row, and none of them should wait for another or be lost.
  const one = FieldValue.increment(1);
  const again = () => db.batch()
    .update(visitRef, { views: one, last_at: at })
    .set(dayRef, { views: one }, { merge: true })
    .commit();
  if (visit.exists) { await again(); return true; }
  try {
    await db.batch()
      .create(visitRef, {
        date, ip, views: 1, first_page: cleanPage(page), first_at: at, last_at: at,
        ...placeOf(headers),
        expires_at: Timestamp.fromMillis(Date.now() + KEEP_DAYS * DAY_MS),
      })
      .set(dayRef, { visitors: one, views: one }, { merge: true })
      .commit();
  } catch (error) {
    if (error?.code !== 6) throw error; // 6: another tab created the row first.
    await again();
  }
  await removeExpired(db);
  return true;
}

/** Each new row takes a few expired ones with it, so nothing outlives 30 days for long. */
async function removeExpired(db, limit = 10) {
  try {
    const old = await db.collection('site_visits').where('expires_at', '<=', Timestamp.now()).limit(limit).get();
    await Promise.all(old.docs.map((row) => row.ref.delete()));
  } catch { /* The next visit tries again. */ }
}

export async function visitHandler(req, res) {
  try {
    await recordVisit(req.headers, req.body?.page);
  } catch (error) {
    // Counting must never be something a visitor can notice.
    console.error('[visits]', error?.message ?? error);
  }
  res.statusCode = 204;
  return res.end();
}

/* --------------------------------- staff --------------------------------- */

async function ripe(call, resource) {
  const url = `https://stat.ripe.net/data/${call}/data.json?resource=${encodeURIComponent(resource)}`;
  const response = await fetch(url, { signal: AbortSignal.timeout(4000) });
  if (!response.ok) throw new Error(`RIPE answered ${response.status}`);
  return (await response.json()).data;
}

/** Provider names for these blocks; looked up once and remembered. */
async function providersFor(db, networks) {
  const names = new Map();
  if (networks.length === 0) return names;
  const refs = networks.map((network) => db.collection('networks').doc(network.replaceAll(':', '_')));
  const known = await db.getAll(...refs);
  await Promise.all(networks.map(async (network, index) => {
    if (known[index].exists) { names.set(network, known[index].get('provider')); return; }
    try {
      const asn = (await ripe('network-info', network)).asns?.[0];
      const provider = asn ? providerName((await ripe('as-overview', `AS${asn}`)).holder) : null;
      names.set(network, provider);
      await refs[index].set({ provider, looked_up_at: nowIso() });
    } catch { names.set(network, null); /* Not remembered, so it is asked again. */ }
  }));
  return names;
}

export async function readVisits(db, caller, args) {
  requireStaff(await db.collection('profiles').doc(caller.id).get());
  const from = new Date(Date.parse(today()) - (KEEP_DAYS - 1) * DAY_MS).toISOString().slice(0, 10);
  let query = db.collection('site_visits').orderBy('last_at', 'desc');
  if (typeof args.p_before === 'string') query = query.startAfter(args.p_before);
  await removeExpired(db, 200);
  const [days, visits] = await Promise.all([
    db.collection('site_days').orderBy(FieldPath.documentId()).startAt(from).get(),
    query.limit(PAGE_ROWS + 1).get(),
  ]);
  const rows = visits.docs.slice(0, PAGE_ROWS).map((snap) => {
    const { expires_at: _expires, ...row } = snap.data();
    return { id: snap.id, ...row };
  });
  const providers = await providersFor(db, [...new Set(rows.map((row) => networkOf(row.ip)))]);
  return {
    today: today(),
    days: days.docs.map((snap) => ({ date: snap.id, ...snap.data() })).reverse(),
    rows: rows.map((row) => ({ ...row, provider: providers.get(networkOf(row.ip)) ?? null })),
    more: visits.docs.length > PAGE_ROWS,
  };
}
