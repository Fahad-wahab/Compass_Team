import { getApp, getApps, initializeApp } from 'firebase-admin/app';
import { getAuth, type DecodedIdToken } from 'firebase-admin/auth';
import fs from 'fs';
import path from 'path';

export interface FirebaseAppletConfig {
  projectId: string;
  firestoreDatabaseId: string;
}

export interface VerifiedUser {
  uid: string;
  email: string;
  name: string;
  emailVerified: boolean;
  idToken: string;
}

export class AuthError extends Error {
  readonly statusCode: number;

  constructor(message: string, statusCode: number) {
    super(message);
    this.name = 'AuthError';
    this.statusCode = statusCode;
  }
}

let cachedConfig: FirebaseAppletConfig | null = null;

export function getFirebaseConfig(): FirebaseAppletConfig {
  if (cachedConfig) {
    return cachedConfig;
  }

  const configPath = path.resolve(process.cwd(), 'firebase-applet-config.json');
  if (!fs.existsSync(configPath)) {
    throw new Error('firebase-applet-config.json is missing from the project root.');
  }

  const raw = fs.readFileSync(configPath, 'utf-8');
  const parsed = JSON.parse(raw) as Partial<FirebaseAppletConfig>;

  if (!parsed.projectId || parsed.projectId === 'remixed-project-id') {
    throw new Error('Firebase projectId is not configured in firebase-applet-config.json.');
  }

  cachedConfig = {
    projectId: parsed.projectId,
    firestoreDatabaseId: parsed.firestoreDatabaseId || '(default)',
  };

  return cachedConfig;
}

function getFirebaseAdminAuth() {
  const { projectId } = getFirebaseConfig();
  const app = getApps().length > 0 ? getApp() : initializeApp({ projectId });
  return getAuth(app);
}

export async function verifyBearerToken(authHeader: string | undefined): Promise<VerifiedUser> {
  if (!authHeader || !authHeader.startsWith('Bearer ')) {
    throw new AuthError('Missing or invalid Authorization header.', 401);
  }

  const idToken = authHeader.slice('Bearer '.length).trim();
  if (!idToken) {
    throw new AuthError('Empty authentication token.', 401);
  }

  let decoded: DecodedIdToken;
  try {
    decoded = await getFirebaseAdminAuth().verifyIdToken(idToken);
  } catch {
    throw new AuthError('Invalid or expired authentication session. Please sign in again.', 401);
  }

  if (!decoded.uid || !decoded.email) {
    throw new AuthError('Authenticated account is missing a verified email.', 403);
  }

  if (decoded.email_verified !== true) {
    throw new AuthError('Email verification is required to access your Compass profile.', 403);
  }

  const tokenName =
    typeof decoded.name === 'string' && decoded.name.trim().length > 0
      ? decoded.name.trim()
      : decoded.email.split('@')[0] || 'Student';

  return {
    uid: decoded.uid,
    email: decoded.email,
    name: tokenName,
    emailVerified: true,
    idToken,
  };
}
