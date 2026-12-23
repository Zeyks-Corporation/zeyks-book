/**
 * Server-only Firebase access: Firestore and ID-token checks.
 *
 * The service account key lives in FIREBASE_SERVICE_ACCOUNT, as the JSON itself
 * or as base64 of it. It bypasses every Firestore rule, so it must never be
 * prefixed with VITE_ and never reach the browser.
 */

import { cert, getApps, initializeApp } from 'firebase-admin/app';
import { getAuth } from 'firebase-admin/auth';
import { initializeFirestore } from 'firebase-admin/firestore';

/** The one project behind this site; the browser signs in to the same one. */
const PROJECT = 'zeyksbook-main';

let services;

/** The emulator accepts unsigned tokens, so it is only ever honoured off Vercel. */
function emulatorProject() {
  if (process.env.VERCEL) return null;
  if (!process.env.FIRESTORE_EMULATOR_HOST || !process.env.FIREBASE_AUTH_EMULATOR_HOST) return null;
  return process.env.FIREBASE_PROJECT_ID || 'demo-zeyks';
}

export function firebaseConfigured() {
  return Boolean(process.env.FIREBASE_SERVICE_ACCOUNT?.trim() || emulatorProject());
}

function readServiceAccount() {
  const raw = process.env.FIREBASE_SERVICE_ACCOUNT?.trim();
  if (!raw) throw new Error('FIREBASE_SERVICE_ACCOUNT is required for server-side Firebase access.');
  let account;
  try {
    account = JSON.parse(raw.startsWith('{') ? raw : Buffer.from(raw, 'base64').toString('utf8'));
  } catch {
    // Never include the value: a parse error message can quote its input.
    throw new Error('FIREBASE_SERVICE_ACCOUNT is not valid JSON.');
  }
  if (!account.project_id || !account.client_email || !account.private_key) {
    throw new Error('FIREBASE_SERVICE_ACCOUNT is not a service account key.');
  }
  // A key from another project would open another database, and every sign-in
  // would be refused with it. Say so instead.
  const expected = process.env.FIREBASE_PROJECT_ID || PROJECT;
  if (account.project_id !== expected) {
    throw new Error(`FIREBASE_SERVICE_ACCOUNT belongs to ${account.project_id}, not ${expected}.`);
  }
  return account;
}

function connect() {
  if (services) return services;
  if (process.env.VERCEL && (process.env.FIREBASE_AUTH_EMULATOR_HOST || process.env.FIRESTORE_EMULATOR_HOST)) {
    throw new Error('Firebase emulator settings are not allowed on a deployment.');
  }
  const demo = emulatorProject();
  const account = demo ? null : readServiceAccount();
  const app = getApps()[0] ?? initializeApp(demo
    ? { projectId: demo }
    : { credential: cert(account), projectId: account.project_id });
  // REST instead of gRPC: a serverless cold start should not load a gRPC stack.
  // The emulator only treats gRPC calls as the server's own.
  const db = initializeFirestore(app, { preferRest: !demo });
  services = { db, auth: getAuth(app) };
  return services;
}

export const firestore = () => connect().db;
export const adminAuth = () => connect().auth;

/** Verify a Firebase ID token and return only the facts the server uses. */
export async function verifyIdentity(token) {
  const claims = await adminAuth().verifyIdToken(token);
  return {
    id: claims.uid,
    email: typeof claims.email === 'string' ? claims.email.trim().toLowerCase() : null,
    emailVerified: claims.email_verified === true,
    name: typeof claims.name === 'string' ? claims.name.trim() : '',
  };
}
