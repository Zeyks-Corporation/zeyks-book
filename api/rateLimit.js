import { createHash } from 'node:crypto';
import { Timestamp } from 'firebase-admin/firestore';
import { firestore } from '../server/firebaseAdmin.js';
import { publicAddress } from '../server/visits.js';

const WINDOW_MS = 60_000;
const MAX_REQUESTS = 5;
const MAX_LOCAL_KEYS = 5_000;
const localWindows = new Map();
let cleanupCounter = 0;

function callerIp(req) {
  // Behind Cloudflare the caller is Cloudflare, so strangers would share one limit.
  return publicAddress(req.headers) || req.socket?.remoteAddress || 'unknown';
}

function allowLocal(ipHash, now) {
  const current = (localWindows.get(ipHash) ?? []).filter((time) => now - time < WINDOW_MS);
  if (current.length >= MAX_REQUESTS) {
    localWindows.set(ipHash, current);
    return false;
  }
  current.push(now);
  localWindows.set(ipHash, current);
  if (localWindows.size > MAX_LOCAL_KEYS) {
    for (const [key, times] of localWindows) {
      if (!times.some((time) => now - time < WINDOW_MS)) localWindows.delete(key);
      if (localWindows.size <= MAX_LOCAL_KEYS) break;
    }
  }
  return true;
}

/** Shared Firestore-backed contact throttling, atomic across Vercel instances. */
export async function allowContactRequest(req, now = Date.now()) {
  const ipHash = createHash('sha256').update(callerIp(req)).digest('hex');
  let db;
  try {
    db = firestore();
  } catch (error) {
    // Never send real mail without the shared rate limiter. Simulation mode
    // may use a bounded process-local limiter because it sends no email.
    if (process.env.VERCEL && process.env.RESEND_API_KEY) throw error;
    return allowLocal(ipHash, now);
  }

  const slot = Math.floor(now / WINDOW_MS);
  const limits = db.collection('api_rate_limits');
  const ref = limits.doc(`${ipHash}_${slot}`);
  const allowed = await db.runTransaction(async (tx) => {
    const seen = await tx.get(ref);
    const count = seen.exists ? seen.get('request_count') : 0;
    if (count >= MAX_REQUESTS) return false;
    tx.set(ref, { request_count: count + 1, expires_at: Timestamp.fromMillis((slot + 2) * WINDOW_MS) });
    return true;
  });

  cleanupCounter += 1;
  if (cleanupCounter % 16 === 1) {
    try {
      const expired = await limits.where('expires_at', '<=', Timestamp.fromMillis(now)).limit(50).get();
      await Promise.all(expired.docs.map((row) => row.ref.delete()));
    } catch { /* Old counters are harmless; the next cleanup takes them. */ }
  }
  return allowed;
}
