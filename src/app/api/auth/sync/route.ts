import { NextResponse } from 'next/server';
import { getAuthenticatedAppUser } from '@/lib/auth';

export const dynamic = 'force-dynamic';

function sanitizeString(value: unknown, maxLen: number): string | undefined {
  if (typeof value !== 'string') return undefined;
  const trimmed = value.trim();
  return trimmed ? trimmed.slice(0, maxLen) : '';
}

export async function GET(req: Request) {
  const ctx = await getAuthenticatedAppUser(req);
  if (!ctx) {
    return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
  }

  return NextResponse.json({
    authenticated: true,
    user: {
      id: ctx.user.id,
      clerkId: ctx.user.clerkId,
      email: ctx.user.email,
      name: ctx.user.name,
      phone: ctx.user.phone,
      city: ctx.user.city,
      role: ctx.user.role,
      lastLoginAt: ctx.user.lastLoginAt,
      isActive: ctx.user.isActive,
    },
  });
}

export async function POST(req: Request) {
  let overrides: { name?: string; phone?: string; city?: string } | undefined;
  try {
    const body = await req.json().catch(() => null);
    if (body && typeof body === 'object') {
      const name = sanitizeString((body as Record<string, unknown>).name, 120);
      const phone = sanitizeString((body as Record<string, unknown>).phone, 32);
      const city = sanitizeString((body as Record<string, unknown>).city, 120);
      overrides = {
        ...(name !== undefined ? { name } : {}),
        ...(phone !== undefined ? { phone } : {}),
        ...(city !== undefined ? { city } : {}),
      };
    }
  } catch {
    overrides = undefined;
  }

  const ctx = await getAuthenticatedAppUser(req, overrides);
  if (!ctx) {
    return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
  }

  return NextResponse.json(
    {
      synced: true,
      sessionId: ctx.sessionId,
      user: {
        id: ctx.user.id,
        clerkId: ctx.user.clerkId,
        email: ctx.user.email,
        name: ctx.user.name,
        phone: ctx.user.phone,
        city: ctx.user.city,
        role: ctx.user.role,
        lastLoginAt: ctx.user.lastLoginAt,
        isActive: ctx.user.isActive,
      },
    },
    { status: 200 }
  );
}
