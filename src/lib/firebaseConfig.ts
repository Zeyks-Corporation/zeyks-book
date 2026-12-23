/**
 * The Firebase web config. These values identify the project; they are public by
 * design and grant nothing by themselves. The secret is the service account key,
 * which only the server reads (see server/firebaseAdmin.js).
 */

const env = (name: string): string | undefined => {
  try {
    // @ts-ignore - import.meta is available in Vite environment
    return (import.meta.env?.[name] as string | undefined) || undefined;
  } catch {
    return undefined;
  }
};

export const firebaseConfig = {
  apiKey: env('VITE_FIREBASE_API_KEY') ?? 'AIzaSyBuor19faX61QSB7MbgkzCFMgTI1qipFCk',
  /**
   * The host that runs Google's sign-in window. `vercel.json` forwards
   * `/__/auth/*` to Firebase, so this can be the site's own domain once that
   * address is an allowed redirect URI on the project's Google OAuth client.
   */
  authDomain: env('VITE_FIREBASE_AUTH_DOMAIN') ?? 'zeyksbook-main.firebaseapp.com',
  projectId: env('VITE_FIREBASE_PROJECT_ID') ?? 'zeyksbook-main',
  storageBucket: 'zeyksbook-main.firebasestorage.app',
  messagingSenderId: '669565902546',
  appId: env('VITE_FIREBASE_APP_ID') ?? '1:669565902546:web:e758e1a8f255af2ae1d70b',
};

/** Local testing only: the address of the Firebase Auth emulator. */
export const authEmulatorUrl = env('VITE_FIREBASE_AUTH_EMULATOR');
