import { initializeApp, type FirebaseApp } from 'firebase/app';
import { getAuth, onAuthStateChanged, signInAnonymously, type Auth } from 'firebase/auth';
import { getFirestore, type Firestore } from 'firebase/firestore';
import { getDatabase, onValue, ref, type Database } from 'firebase/database';

const env = import.meta.env;

const config = {
  apiKey: env.VITE_FIREBASE_API_KEY as string | undefined,
  authDomain: env.VITE_FIREBASE_AUTH_DOMAIN as string | undefined,
  projectId: env.VITE_FIREBASE_PROJECT_ID as string | undefined,
  appId: env.VITE_FIREBASE_APP_ID as string | undefined,
  databaseURL: env.VITE_FIREBASE_DATABASE_URL as string | undefined,
  storageBucket: env.VITE_FIREBASE_STORAGE_BUCKET as string | undefined,
  messagingSenderId: env.VITE_FIREBASE_MESSAGING_SENDER_ID as string | undefined,
};

export const isFirebaseConfigured = Boolean(
  config.apiKey && config.authDomain && config.projectId && config.appId && config.databaseURL,
);

export interface Fb {
  app: FirebaseApp;
  auth: Auth;
  db: Firestore;
  rtdb: Database;
}

let fb: Fb | null = null;

export function getFb(): Fb {
  if (!fb) {
    const app = initializeApp(config, 'aof-tournament');
    fb = { app, auth: getAuth(app), db: getFirestore(app), rtdb: getDatabase(app) };
    onValue(ref(fb.rtdb, '.info/serverTimeOffset'), (s) => {
      offset = Number(s.val()) || 0;
    });
  }
  return fb;
}

let offset = 0;
/** サーバー時刻(ms)。RTDB の serverTimeOffset で補正する。 */
export function serverNow(): number {
  return Date.now() + offset;
}

let authPromise: Promise<string> | null = null;

/** 匿名認証でサインインし、uid を返す。 */
export function ensureAuth(): Promise<string> {
  if (!authPromise) {
    const { auth } = getFb();
    authPromise = new Promise<string>((resolve, reject) => {
      const off = onAuthStateChanged(auth, (user) => {
        if (user) {
          off();
          resolve(user.uid);
        }
      });
      signInAnonymously(auth).catch((e) => {
        authPromise = null;
        reject(e);
      });
    });
  }
  return authPromise;
}
