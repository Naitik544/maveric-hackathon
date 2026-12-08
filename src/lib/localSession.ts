import { createHmac, randomBytes, timingSafeEqual } from 'node:crypto';
import { isValidClerkPublishableKey } from '@/lib/clerkConfig';

export const LOCAL_SESSION_COOKIE_NAME = 'safebank_local_session';
export const LOCAL_SESSION_TTL_SECONDS = 60 * 60 * 24; // 24 hours

export interface LocalSessionPayload {
  uid: string;
  sid: string;
  role: 'user' | 'admin';
  exp: number;
}

declare global {
  var __safebankLocalSessionSecret: string | undefined;
}

export function isLocalAuthAllowed(): boolean {
  const publishableKey = process.env.NEXT_PUBLIC_CLERK_PUBLISHABLE_KEY;
  if (isValidClerkPublishableKey(publishableKey)) {
    return false;
  }
  const clerkSecret = (process.env.CLERK_SECRET_KEY || '').trim();
  if (clerkSecret.startsWith('sk_live_')) {
    return false;
  }
  return true;
}

function getLocalSessionSecret(): string {
  const configured =
    process.env.LOCAL_SESSION_SECRET ||
    process.env.SAFEBANK_LOCAL_SESSION_SECRET ||
    process.env.SAFEBANK_TEST_AUTH_SECRET ||
    process.env.INTERNAL_SERVICE_SECRET;
  if (configured && configured.trim().length >= 16) {
    return configured.trim();
  }
  if (!globalThis.__safebankLocalSessionSecret) {
    globalThis.__safebankLocalSessionSecret = randomBytes(32).toString('hex');
  }
  return globalThis.__safebankLocalSessionSecret;
}

function signEncodedPayload(encodedPayload: string): string {
  return createHmac('sha256', getLocalSessionSecret())
    .update(encodedPayload)
    .digest('base64url');
}

export function signLocalSessionToken(
  payload: Omit<LocalSessionPayload, 'exp'> & { exp?: number }
): string {
  const fullPayload: LocalSessionPayload = {
    uid: payload.uid,
    sid: payload.sid,
    role: payload.role === 'admin' ? 'admin' : 'user',
    exp: payload.exp ?? Date.now() + LOCAL_SESSION_TTL_SECONDS * 1000,
  };
  const encoded = Buffer.from(JSON.stringify(fullPayload), 'utf8').toString('base64url');
  const signature = signEncodedPayload(encoded);
  return `${encoded}.${signature}`;
}

export function verifyLocalSessionToken(token: string): LocalSessionPayload | null {
  if (!isLocalAuthAllowed() || !token) {
    return null;
  }

  const dotIdx = token.indexOf('.');
  if (dotIdx <= 0 || dotIdx === token.length - 1) {
    return null;
  }

  const encoded = token.slice(0, dotIdx);
  const providedSig = token.slice(dotIdx + 1);
  if (!encoded || !providedSig || providedSig.includes('.')) {
    return null;
  }

  const expectedSig = signEncodedPayload(encoded);
  const expectedBuf = Buffer.from(expectedSig, 'utf8');
  const providedBuf = Buffer.from(providedSig, 'utf8');
  if (expectedBuf.length !== providedBuf.length) {
    return null;
  }
  if (!timingSafeEqual(expectedBuf, providedBuf)) {
    return null;
  }

  try {
    const decoded = JSON.parse(
      Buffer.from(encoded, 'base64url').toString('utf8')
    ) as Partial<LocalSessionPayload>;

    if (
      typeof decoded.uid !== 'string' ||
      !decoded.uid ||
      typeof decoded.sid !== 'string' ||
      !decoded.sid ||
      typeof decoded.exp !== 'number' ||
      decoded.exp <= Date.now()
    ) {
      return null;
    }

    return {
      uid: decoded.uid,
      sid: decoded.sid,
      role: decoded.role === 'admin' ? 'admin' : 'user',
      exp: decoded.exp,
    };
  } catch {
    return null;
  }
}

export function extractLocalSessionCookie(req?: Request): string | null {
  if (!req) return null;
  const cookieHeader = req.headers.get('cookie');
  if (!cookieHeader) return null;

  const pairs = cookieHeader.split(';');
  for (const pair of pairs) {
    const eqIdx = pair.indexOf('=');
    if (eqIdx === -1) continue;
    const name = pair.slice(0, eqIdx).trim();
    if (name !== LOCAL_SESSION_COOKIE_NAME) continue;
    const rawValue = pair.slice(eqIdx + 1).trim();
    if (!rawValue) return null;
    try {
      return decodeURIComponent(rawValue);
    } catch {
      return rawValue;
    }
  }
  return null;
}

function isHttpsRequest(req?: Request): boolean {
  if (!req) return false;
  const forwardedProto = req.headers.get('x-forwarded-proto');
  if (forwardedProto) {
    return forwardedProto.split(',')[0].trim().toLowerCase() === 'https';
  }
  return req.url.startsWith('https://');
}

export function buildLocalSessionCookieHeader(token: string, req?: Request): string {
  const parts = [
    `${LOCAL_SESSION_COOKIE_NAME}=${encodeURIComponent(token)}`,
    'HttpOnly',
    'SameSite=Lax',
    'Path=/',
    `Max-Age=${LOCAL_SESSION_TTL_SECONDS}`,
  ];
  if (isHttpsRequest(req)) {
    parts.push('Secure');
  }
  return parts.join('; ');
}

export function buildClearLocalSessionCookieHeader(req?: Request): string {
  const parts = [
    `${LOCAL_SESSION_COOKIE_NAME}=`,
    'HttpOnly',
    'SameSite=Lax',
    'Path=/',
    'Max-Age=0',
  ];
  if (isHttpsRequest(req)) {
    parts.push('Secure');
  }
  return parts.join('; ');
}
