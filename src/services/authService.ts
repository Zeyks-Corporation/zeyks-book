/**
 * Authentication, in one place, on top of Firebase Auth.
 *
 * Google is the only way in. There are no passwords here: the first sign-in
 * creates an account that is view only until a plan is assigned to it.
 *
 * What this file guarantees: the identity it reports is the one Firebase holds
 * right now, and a sign-out is only reported once this browser has let go of it.
 */

import {
  GoogleAuthProvider, browserPopupRedirectResolver, onAuthStateChanged,
  signInWithPopup, signOut as endSession,
} from 'firebase/auth';
import type { User } from 'firebase/auth';
import { auth, claimProfile, cloud, fetchMyProfile } from '../lib/firebase';
import { ownProfileRow, resolveSignOutOutcome, signOutScope } from '../lib/session';
import type { SignOutKind, SignOutOutcome } from '../lib/session';

export interface SessionUser { id: string; email: string }
type Session = { user: SessionUser };

const toSession = (user: User): Session => ({ user: { id: user.uid, email: user.email ?? '' } });

const OFFLINE = 'You appear to be offline. Check your connection and try again.';
const GENERIC_SIGNIN = 'Google sign-in could not finish. Please try again.';

/** Sentences for the ways Google's window can end. Closing it is not an error. */
const SIGN_IN_MESSAGES: Record<string, string | null> = {
  'auth/popup-closed-by-user': null,
  'auth/cancelled-popup-request': null,
  'auth/popup-blocked': 'Your browser blocked Google’s window. Allow pop-ups for this site, then press the button again.',
  'auth/network-request-failed': OFFLINE,
  'auth/too-many-requests': 'Too many attempts. Please wait a minute and try again.',
  'auth/user-disabled': 'This account has been turned off. Contact us if that is a mistake.',
  'auth/unauthorized-domain': 'Google sign-in is not switched on for this web address yet.',
};

/**
 * Open Google's account chooser. Reports whether someone signed in and, when
 * they did not, a sentence for them (null when they closed the window).
 *
 * `select_account` always shows the chooser, so a shared computer never signs in
 * whoever used Google last. The window must open straight from the click, so
 * nothing is awaited before it.
 */
export async function signInWithGoogle(): Promise<{ signedIn: boolean; error: string | null }> {
  const provider = new GoogleAuthProvider();
  provider.setCustomParameters({ prompt: 'select_account' });
  try {
    await signInWithPopup(auth, provider, browserPopupRedirectResolver);
    return { signedIn: true, error: null };
  } catch (error) {
    const code = (error as { code?: string } | null)?.code ?? '';
    return { signedIn: false, error: code in SIGN_IN_MESSAGES ? SIGN_IN_MESSAGES[code]! : GENERIC_SIGNIN };
  }
}

/**
 * Sign the current user out.
 *
 * Everywhere first asks the server to revoke the other devices' sessions, which
 * needs this session still alive. If that fails this device is signed out all
 * the same, and the person is told the others were not.
 */
export async function signOut(kind: SignOutKind = 'this-device'): Promise<SignOutOutcome> {
  let firstError: string | null = null;
  if (signOutScope(kind) === 'global') {
    const { error } = await cloud.rpc('sign_out_everywhere');
    if (error) firstError = 'Your other devices could not be signed out. Sign in and try again.';
  }
  let localError: string | null = null;
  try {
    await endSession(auth);
  } catch {
    localError = 'This device could not be signed out. Please try again.';
  }
  return resolveSignOutOutcome({
    firstError,
    localRetryError: localError,
    sessionCleared: auth.currentUser === null,
  });
}

/**
 * Who is signed in, right now.
 *
 * Firebase restores the saved session and checks it with its server before
 * `authStateReady` settles, so an account that was removed or signed out
 * elsewhere does not come back. With no network that check cannot happen: the
 * answer is then "nobody", and the app offers its read-only offline copy.
 */
export async function getSession(): Promise<{ session: Session | null; error: string | null }> {
  try {
    if (typeof navigator !== 'undefined' && navigator.onLine === false) return { session: null, error: null };
    await auth.authStateReady();
    return { session: auth.currentUser ? toSession(auth.currentUser) : null, error: null };
  } catch {
    return { session: null, error: 'Your session could not be checked. Please sign in again.' };
  }
}

/**
 * The bearer token the API server expects on every authenticated route.
 *
 * Returns `null` when signed out; the server then answers 401 and the caller
 * treats it as "session ended", not a malformed request.
 */
export async function getAccessToken(): Promise<string | null> {
  try {
    return await auth.currentUser?.getIdToken() ?? null;
  } catch {
    return null;
  }
}

/** Subscribe to sign-ins and sign-outs, in this tab or another one. */
export function onAuthStateChange(
  callback: (event: string, session: Session | null) => void,
): () => void {
  let first = true;
  return onAuthStateChanged(auth, (user) => {
    const event = first ? 'INITIAL_SESSION' : user ? 'SIGNED_IN' : 'SIGNED_OUT';
    first = false;
    callback(event, user ? toSession(user) : null);
  });
}

/**
 * Fetch the signed-in user's profile row, which carries the app-level role.
 *
 * `claim_profile` runs when no profile exists yet, so the very first sign-in
 * lands a usable record. The role field defaults to 'user'.
 *
 * The row is accepted only when it belongs to `userId`. Staff may read every
 * profile, so without that check another person's profile could be shown as the
 * current one.
 */
export async function getProfile(userId: string): Promise<{
  profile: {
    id: string;
    email: string;
    fullName: string;
    appRole: 'user' | 'plus' | 'premium';
    isStaff: boolean;
    createdAt: string;
  } | null;
  error: string | null;
}> {
  try {
    let row = ownProfileRow(await fetchMyProfile(userId), userId);
    if (!row) {
      const claimed = await claimProfile();
      if (claimed) row = ownProfileRow(await fetchMyProfile(userId), userId);
    }
    if (!row) return { profile: null, error: 'Could not load your account profile. Please retry.' };
    const user = auth.currentUser?.uid === userId ? auth.currentUser : null;
    const email = row.email || user?.email || '';
    return {
      profile: {
        id: row.id,
        email,
        fullName: row.full_name || user?.displayName || email.split('@')[0] || '',
        appRole: (['user', 'plus', 'premium'].includes(row.role) ? row.role : 'user') as 'user' | 'plus' | 'premium',
        isStaff: row.is_staff === true,
        createdAt: new Date(user?.metadata.creationTime ?? Date.now()).toISOString(),
      },
      error: null,
    };
  } catch (e) {
    return { profile: null, error: e instanceof Error ? e.message : 'Profile error' };
  }
}
