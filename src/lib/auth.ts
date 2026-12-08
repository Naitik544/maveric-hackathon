import { createHash, createHmac, timingSafeEqual } from 'node:crypto';
import { auth, currentUser } from '@clerk/nextjs/server';
import { db, type AppUserRecord } from '@/lib/db';
import {
  extractLocalSessionCookie,
  isLocalAuthAllowed,
  verifyLocalSessionToken,
} from '@/lib/localSession';

export interface AuthenticatedContext {
  user: AppUserRecord;
  sessionId: string;
  authSource: 'clerk' | 'test-harness' | 'local-session';
}

function parseAdminEmails(): Set<string> {
  const raw = process.env.ADMIN_EMAILS || '';
  return new Set(
    raw
      .split(',')
      .map((s) => s.trim().toLowerCase())
      .filter(Boolean)
  );
}

function resolveUserRole(clerkRole: unknown, email: string, existingRole?: string): 'admin' | 'user' {
  if (clerkRole === 'admin') return 'admin';
  if (parseAdminEmails().has(email.toLowerCase())) return 'admin';
  if (existingRole === 'admin') return 'admin';
  return 'user';
}

export function hashSessionToken(rawToken: string): string {
  return createHash('sha256').update(rawToken).digest('hex');
}

function constantTimeMatch(expected: string, actual: string): boolean {
  const expectedBuf = Buffer.from(expected, 'utf8');
  const actualBuf = Buffer.from(actual, 'utf8');
  if (expectedBuf.length !== actualBuf.length) return false;
  return timingSafeEqual(expectedBuf, actualBuf);
}

export function signTestAuthHeader(userId: string, role: 'user' | 'admin', secret: string): string {
  return createHmac('sha256', secret).update(`${userId}:${role}`).digest('hex');
}

function isTestHarnessAllowed(): boolean {
  const clerkSecret = process.env.CLERK_SECRET_KEY || '';
  if (clerkSecret.startsWith('sk_live_')) {
    return false;
  }
  if (process.env.NODE_ENV === 'test') {
    return true;
  }
  return (
    process.env.SAFEBANK_TEST_MODE === 'enabled' &&
    Boolean(process.env.SAFEBANK_TEST_AUTH_SECRET && process.env.SAFEBANK_TEST_AUTH_SECRET.length >= 24)
  );
}

function extractTestAuth(req?: Request): {
  clerkId: string;
  email: string;
  name: string;
  role: 'user' | 'admin';
  city: string | null;
} | null {
  if (!isTestHarnessAllowed() || !req) {
    return null;
  }

  const configuredSecret = process.env.SAFEBANK_TEST_AUTH_SECRET;
  if (!configuredSecret || configuredSecret.length < 24) {
    return null;
  }

  const providedSecret = req.headers.get('x-test-auth-secret') || '';
  const providedSig = req.headers.get('x-test-auth-sig') || '';
  const userId = req.headers.get('x-test-user-id')?.trim();
  if (!userId) return null;

  const rawRole = req.headers.get('x-test-user-role') === 'admin' ? 'admin' : 'user';
  const expectedSig = signTestAuthHeader(userId, rawRole, configuredSecret);

  const validSecret = providedSecret ? constantTimeMatch(configuredSecret, providedSecret) : false;
  const validSig = providedSig ? constantTimeMatch(expectedSig, providedSig) : false;

  if (!validSecret && !validSig) {
    return null;
  }

  const email =
    req.headers.get('x-test-user-email')?.trim() || `${userId}@test.safebank.local`;
  const name = req.headers.get('x-test-user-name')?.trim() || 'Test Guardian';
  const city = req.headers.get('x-test-user-city')?.trim() || null;

  return {
    clerkId: userId,
    email,
    name,
    role: rawRole,
    city,
  };
}

export async function getAuthenticatedAppUser(
  req?: Request,
  profileOverrides?: { name?: string; phone?: string; city?: string }
): Promise<AuthenticatedContext | null> {
  const testIdentity = extractTestAuth(req);
  if (testIdentity) {
    const existing = await db.user.findUnique({ where: { clerkId: testIdentity.clerkId } });
    const now = new Date();
    const user = await db.user.upsert({
      where: { clerkId: testIdentity.clerkId },
      create: {
        clerkId: testIdentity.clerkId,
        email: testIdentity.email,
        name: profileOverrides?.name ?? testIdentity.name,
        phone: profileOverrides?.phone ?? null,
        city: profileOverrides?.city ?? testIdentity.city,
        role: testIdentity.role,
        lastLoginAt: now,
        isActive: true,
      },
      update: {
        email: testIdentity.email,
        name: profileOverrides?.name ?? existing?.name ?? testIdentity.name,
        phone: profileOverrides?.phone !== undefined ? profileOverrides.phone : existing?.phone ?? null,
        city: profileOverrides?.city !== undefined ? profileOverrides.city : existing?.city ?? testIdentity.city,
        role: testIdentity.role,
        lastLoginAt: now,
        isActive: true,
      },
    });

    const sessionId = `test-sess-${testIdentity.clerkId}`;
    await db.userSession.upsert({
      where: { sessionToken: hashSessionToken(sessionId) },
      create: {
        userId: user.id,
        sessionToken: hashSessionToken(sessionId),
        ipAddress: req?.headers.get('x-forwarded-for')?.split(',')[0]?.trim() || '127.0.0.1',
        userAgent: req?.headers.get('user-agent')?.slice(0, 500) || 'node-test',
        expiresAt: new Date(Date.now() + 24 * 60 * 60 * 1000),
      },
      update: {
        expiresAt: new Date(Date.now() + 24 * 60 * 60 * 1000),
        revokedAt: null,
      },
    });

    return { user, sessionId, authSource: 'test-harness' };
  }

  // Local credential session fallback when Clerk is not configured (and never when sk_live_)
  if (isLocalAuthAllowed() && req) {
    const rawCookie = extractLocalSessionCookie(req);
    if (rawCookie) {
      const payload = verifyLocalSessionToken(rawCookie);
      if (payload) {
        const sessionToken = hashSessionToken(payload.sid);
        const session = await db.userSession.findUnique({
          where: { sessionToken },
        });
        if (
          session &&
          session.userId === payload.uid &&
          !session.revokedAt &&
          new Date(session.expiresAt).getTime() > Date.now()
        ) {
          const existingUser = await db.user.findUnique({ where: { id: payload.uid } });
          if (existingUser && existingUser.isActive) {
            let resolvedUser = existingUser;
            if (
              profileOverrides &&
              (profileOverrides.name !== undefined ||
                profileOverrides.phone !== undefined ||
                profileOverrides.city !== undefined)
            ) {
              resolvedUser = await db.user.update({
                where: { id: existingUser.id },
                data: {
                  name:
                    profileOverrides.name !== undefined
                      ? profileOverrides.name || null
                      : existingUser.name,
                  phone:
                    profileOverrides.phone !== undefined
                      ? profileOverrides.phone || null
                      : existingUser.phone,
                  city:
                    profileOverrides.city !== undefined
                      ? profileOverrides.city || null
                      : existingUser.city,
                  lastLoginAt: new Date(),
                },
              });
            }
            return {
              user: resolvedUser,
              sessionId: payload.sid,
              authSource: 'local-session',
            };
          }
        }
      }
    }
  }

  // In test mode without valid signed test headers or valid local session, strictly fail closed
  if (isTestHarnessAllowed()) {
    return null;
  }

  const clerkKey = process.env.CLERK_SECRET_KEY || '';
  if (!clerkKey || clerkKey.includes('your_') || clerkKey.includes('placeholder')) {
    return null;
  }

  try {
    const authState = await auth();
    if (!authState?.userId) {
      return null;
    }

    const clerkUser = await currentUser();
    const primaryEmail =
      clerkUser?.emailAddresses?.find(
        (e) => e.id === clerkUser.primaryEmailAddressId
      )?.emailAddress ||
      clerkUser?.emailAddresses?.[0]?.emailAddress ||
      `${authState.userId}@users.clerk.local`;

    const fullName =
      [clerkUser?.firstName, clerkUser?.lastName].filter(Boolean).join(' ').trim() ||
      clerkUser?.username ||
      null;

    const existing = await db.user.findUnique({ where: { clerkId: authState.userId } });
    const role = resolveUserRole(clerkUser?.publicMetadata?.role, primaryEmail, existing?.role);
    const now = new Date();

    const user = await db.user.upsert({
      where: { clerkId: authState.userId },
      create: {
        clerkId: authState.userId,
        email: primaryEmail,
        name: profileOverrides?.name ?? fullName,
        phone:
          profileOverrides?.phone ??
          clerkUser?.primaryPhoneNumber?.phoneNumber ??
          null,
        city:
          profileOverrides?.city ??
          (typeof clerkUser?.unsafeMetadata?.city === 'string'
            ? clerkUser.unsafeMetadata.city
            : null),
        role,
        lastLoginAt: now,
        isActive: true,
      },
      update: {
        email: primaryEmail,
        name: profileOverrides?.name ?? existing?.name ?? fullName,
        phone:
          profileOverrides?.phone !== undefined
            ? profileOverrides.phone
            : existing?.phone ?? clerkUser?.primaryPhoneNumber?.phoneNumber ?? null,
        city:
          profileOverrides?.city !== undefined
            ? profileOverrides.city
            : existing?.city ??
              (typeof clerkUser?.unsafeMetadata?.city === 'string'
                ? clerkUser.unsafeMetadata.city
                : null),
        role,
        lastLoginAt: now,
        isActive: true,
      },
    });

    const rawSessionId = authState.sessionId || `${authState.userId}-session`;
    const sessionToken = hashSessionToken(rawSessionId);

    await db.userSession.upsert({
      where: { sessionToken },
      create: {
        userId: user.id,
        sessionToken,
        ipAddress: req?.headers.get('x-forwarded-for')?.split(',')[0]?.trim() || null,
        userAgent: req?.headers.get('user-agent')?.slice(0, 500) || null,
        expiresAt: new Date(Date.now() + 24 * 60 * 60 * 1000),
      },
      update: {
        expiresAt: new Date(Date.now() + 24 * 60 * 60 * 1000),
        revokedAt: null,
      },
    });

    return { user, sessionId: rawSessionId, authSource: 'clerk' };
  } catch {
    return null;
  }
}
