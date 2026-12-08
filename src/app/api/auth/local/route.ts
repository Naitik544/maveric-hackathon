import { randomUUID } from 'node:crypto';
import { NextResponse } from 'next/server';
import { getAuthenticatedAppUser, hashSessionToken } from '@/lib/auth';
import {
  consumeLocalPasswordResetToken,
  createLocalPasswordResetToken,
  db,
  getLocalCredentialByEmail,
  upsertLocalCredential,
  verifyLocalPassword,
  type AppUserRecord,
} from '@/lib/db';
import {
  buildClearLocalSessionCookieHeader,
  buildLocalSessionCookieHeader,
  extractLocalSessionCookie,
  isLocalAuthAllowed,
  LOCAL_SESSION_TTL_SECONDS,
  signLocalSessionToken,
  verifyLocalSessionToken,
} from '@/lib/localSession';

export const dynamic = 'force-dynamic';

const EMAIL_REGEX = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

function sanitizeOptionalText(value: unknown, maxLen: number): string | null {
  if (typeof value !== 'string') return null;
  const trimmed = value.trim();
  return trimmed ? trimmed.slice(0, maxLen) : null;
}

function normalizeEmail(value: unknown): string | null {
  if (typeof value !== 'string') return null;
  const trimmed = value.trim().toLowerCase();
  if (!trimmed || trimmed.length > 191 || !EMAIL_REGEX.test(trimmed)) {
    return null;
  }
  return trimmed;
}

function validatePasswordStrength(value: unknown): string | null {
  if (typeof value !== 'string') return null;
  if (value.length < 8 || value.length > 128 || value.trim().length < 8) {
    return null;
  }
  return value;
}

function serializePublicUser(user: AppUserRecord) {
  return {
    id: user.id,
    clerkId: user.clerkId,
    email: user.email,
    name: user.name,
    phone: user.phone,
    city: user.city,
    role: user.role === 'admin' ? 'admin' : 'user',
    lastLoginAt: user.lastLoginAt,
    isActive: user.isActive,
  };
}

async function createSessionAndCookie(user: AppUserRecord, req: Request): Promise<string> {
  const rawSessionId = randomUUID();
  const sessionToken = hashSessionToken(rawSessionId);

  await db.userSession.upsert({
    where: { sessionToken },
    create: {
      userId: user.id,
      sessionToken,
      ipAddress: req.headers.get('x-forwarded-for')?.split(',')[0]?.trim() || '127.0.0.1',
      userAgent: req.headers.get('user-agent')?.slice(0, 500) || 'local-browser',
      expiresAt: new Date(Date.now() + LOCAL_SESSION_TTL_SECONDS * 1000),
    },
    update: {
      expiresAt: new Date(Date.now() + LOCAL_SESSION_TTL_SECONDS * 1000),
      revokedAt: null,
    },
  });

  const signedToken = signLocalSessionToken({
    uid: user.id,
    sid: rawSessionId,
    role: user.role === 'admin' ? 'admin' : 'user',
  });

  return buildLocalSessionCookieHeader(signedToken, req);
}

export async function GET(req: Request) {
  if (!isLocalAuthAllowed()) {
    return NextResponse.json({ user: null, localAuthEnabled: false }, { status: 200 });
  }

  const ctx = await getAuthenticatedAppUser(req);
  if (!ctx || !ctx.user) {
    return NextResponse.json({ user: null, localAuthEnabled: true }, { status: 200 });
  }

  return NextResponse.json(
    {
      user: serializePublicUser(ctx.user),
      localAuthEnabled: true,
    },
    { status: 200 }
  );
}

export async function POST(req: Request) {
  if (!isLocalAuthAllowed()) {
    return NextResponse.json(
      { error: 'Local authentication is disabled when Clerk is configured' },
      { status: 403 }
    );
  }

  let body: Record<string, unknown>;
  try {
    const parsed = await req.json();
    if (!parsed || typeof parsed !== 'object') {
      return NextResponse.json({ error: 'Invalid JSON request body' }, { status: 400 });
    }
    body = parsed as Record<string, unknown>;
  } catch {
    return NextResponse.json({ error: 'Invalid JSON request body' }, { status: 400 });
  }

  const action = typeof body.action === 'string' ? body.action.trim() : '';

  if (action === 'signup') {
    const email = normalizeEmail(body.email);
    if (!email) {
      return NextResponse.json({ error: 'Please enter a valid email address' }, { status: 400 });
    }

    const password = validatePasswordStrength(body.password);
    if (!password) {
      return NextResponse.json(
        { error: 'Password must be at least 8 characters long' },
        { status: 400 }
      );
    }

    const existingCred = getLocalCredentialByEmail(email);
    const existingUser = await db.user.findUnique({ where: { email } });
    if (existingCred || existingUser) {
      return NextResponse.json(
        { error: 'An account with this email already exists' },
        { status: 409 }
      );
    }

    const name = sanitizeOptionalText(body.name, 120) || email.split('@')[0];
    const city = sanitizeOptionalText(body.city, 120);
    const phone = sanitizeOptionalText(body.phone, 32);
    const now = new Date();

    const user = await db.user.upsert({
      where: { email },
      create: {
        clerkId: `local-${randomUUID()}`,
        email,
        name,
        phone,
        city,
        role: 'user',
        lastLoginAt: now,
        isActive: true,
      },
      update: {
        name,
        phone,
        city,
        lastLoginAt: now,
        isActive: true,
      },
    });

    upsertLocalCredential(user.id, email, password);
    const cookieHeader = await createSessionAndCookie(user, req);

    return NextResponse.json(
      {
        authenticated: true,
        user: serializePublicUser(user),
      },
      {
        status: 201,
        headers: {
          'Set-Cookie': cookieHeader,
        },
      }
    );
  }

  if (action === 'login') {
    const email = normalizeEmail(body.email);
    const password = typeof body.password === 'string' ? body.password : '';
    if (!email || !password) {
      return NextResponse.json(
        { error: 'Email and password are required' },
        { status: 400 }
      );
    }

    const credential = getLocalCredentialByEmail(email);
    const user = await db.user.findUnique({ where: { email } });

    if (
      !credential ||
      !user ||
      !user.isActive ||
      !verifyLocalPassword(password, credential.passwordHash)
    ) {
      return NextResponse.json({ error: 'Invalid email or password' }, { status: 401 });
    }

    const updatedUser = await db.user.update({
      where: { id: user.id },
      data: { lastLoginAt: new Date() },
    });

    const cookieHeader = await createSessionAndCookie(updatedUser, req);

    return NextResponse.json(
      {
        authenticated: true,
        user: serializePublicUser(updatedUser),
      },
      {
        status: 200,
        headers: {
          'Set-Cookie': cookieHeader,
        },
      }
    );
  }

  if (action === 'logout') {
    const rawCookie = extractLocalSessionCookie(req);
    if (rawCookie) {
      const payload = verifyLocalSessionToken(rawCookie);
      if (payload) {
        await db.userSession
          .updateMany({
            where: { sessionToken: hashSessionToken(payload.sid) },
            data: { revokedAt: new Date() },
          })
          .catch(() => {});
      }
    }

    return NextResponse.json(
      { authenticated: false, user: null },
      {
        status: 200,
        headers: {
          'Set-Cookie': buildClearLocalSessionCookieHeader(req),
        },
      }
    );
  }

  if (action === 'forgot-password') {
    const email = normalizeEmail(body.email);
    if (!email) {
      return NextResponse.json({ error: 'Please enter a valid email address' }, { status: 400 });
    }

    const credential = getLocalCredentialByEmail(email);
    const user = await db.user.findUnique({ where: { email } });

    let devResetToken: string | undefined;
    const allowDevResetToken =
      process.env['NODE_ENV'] !== 'production' ||
      (process.env.SAFEBANK_TEST_MODE === 'enabled' &&
        !(process.env.CLERK_SECRET_KEY || '').trim().startsWith('sk_live_'));
    if (credential && user && user.isActive) {
      const generated = createLocalPasswordResetToken(user.id, email);
      if (allowDevResetToken) {
        devResetToken = generated.rawToken;
      }
    }

    return NextResponse.json(
      {
        ok: true,
        message:
          'If an account exists for that email address, password reset instructions have been generated.',
        ...(devResetToken ? { devResetToken } : {}),
      },
      { status: 200 }
    );
  }

  if (action === 'reset-password') {
    const token = typeof body.token === 'string' ? body.token.trim() : '';
    const newPassword = validatePasswordStrength(body.newPassword ?? body.password);

    if (!token) {
      return NextResponse.json({ error: 'Reset token is required' }, { status: 400 });
    }
    if (!newPassword) {
      return NextResponse.json(
        { error: 'New password must be at least 8 characters long' },
        { status: 400 }
      );
    }

    const consumed = consumeLocalPasswordResetToken(token);
    if (!consumed) {
      return NextResponse.json(
        { error: 'Reset token is invalid or has expired' },
        { status: 400 }
      );
    }

    upsertLocalCredential(consumed.userId, consumed.email, newPassword);
    await db.userSession
      .updateMany({
        where: { userId: consumed.userId, revokedAt: null },
        data: { revokedAt: new Date() },
      })
      .catch(() => {});

    return NextResponse.json(
      {
        ok: true,
        message: 'Password updated successfully. You can now sign in with your new password.',
      },
      { status: 200 }
    );
  }

  return NextResponse.json({ error: 'Unsupported auth action' }, { status: 400 });
}
