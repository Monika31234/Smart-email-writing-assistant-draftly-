import { initializeApp, getApps } from 'firebase/app';
import {
  getAuth,
  GoogleAuthProvider,
  onAuthStateChanged,
  signInWithPopup,
  User,
} from 'firebase/auth';
import firebaseConfig from '../../firebase-applet-config.json';

const app = getApps().length ? getApps()[0] : initializeApp(firebaseConfig);
export const auth = getAuth(app);
export const googleAuthProvider = new GoogleAuthProvider();

export const GMAIL_READONLY_SCOPE = 'https://www.googleapis.com/auth/gmail.readonly';
export const GMAIL_MODIFY_SCOPE = 'https://www.googleapis.com/auth/gmail.modify';

export const INBOX_SCOPES_READONLY = [GMAIL_READONLY_SCOPE];
export const INBOX_SCOPES_MODIFY = [GMAIL_READONLY_SCOPE, GMAIL_MODIFY_SCOPE];

// Strictly in-memory OAuth access token cache (never stored in localStorage or sessionStorage)
let cachedGmailAccessToken: string | null = null;

onAuthStateChanged(auth, (user) => {
  if (!user) {
    cachedGmailAccessToken = null;
  }
});

export function getCachedGmailAccessToken(): string | null {
  return cachedGmailAccessToken;
}

export function clearCachedGmailAccessToken(): void {
  cachedGmailAccessToken = null;
}

export async function authorizeGmailPopup(options: {
  includeModifyScope?: boolean;
  loginHint?: string;
}): Promise<{ user: User; accessToken: string; grantedModify: boolean }> {
  const provider = new GoogleAuthProvider();
  provider.addScope(GMAIL_READONLY_SCOPE);
  if (options.includeModifyScope) {
    provider.addScope(GMAIL_MODIFY_SCOPE);
  }
  provider.setCustomParameters({
    prompt: 'consent select_account',
    ...(options.loginHint ? { login_hint: options.loginHint } : {}),
  });

  const result = await signInWithPopup(auth, provider);
  const credential = GoogleAuthProvider.credentialFromResult(result);
  if (!credential?.accessToken) {
    throw new Error('Could not obtain a Gmail authorization token from Google sign-in.');
  }

  cachedGmailAccessToken = credential.accessToken;
  return {
    user: result.user,
    accessToken: credential.accessToken,
    grantedModify: Boolean(options.includeModifyScope),
  };
}
