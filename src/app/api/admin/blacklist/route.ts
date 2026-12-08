import { NextResponse } from 'next/server';
import { getAuthenticatedAppUser } from '@/lib/auth';
import { db } from '@/lib/db';

export const dynamic = 'force-dynamic';

const VALID_BLACKLIST_STATUS = new Set(['Blocked', 'Investigating', 'Removed']);

async function requireAdmin(req: Request) {
  const ctx = await getAuthenticatedAppUser(req);
  if (!ctx) {
    return { error: NextResponse.json({ error: 'Unauthorized' }, { status: 401 }) };
  }
  if (ctx.user.role !== 'admin') {
    return {
      error: NextResponse.json(
        { error: 'Forbidden: Admin privileges required' },
        { status: 403 }
      ),
    };
  }
  return { ctx };
}

export async function GET(req: Request) {
  const guard = await requireAdmin(req);
  if (guard.error) return guard.error;

  const items = await db.scamBlacklist.findMany({
    orderBy: { createdAt: 'desc' },
    take: 200,
  });

  return NextResponse.json({ items }, { status: 200 });
}

export async function POST(req: Request) {
  const guard = await requireAdmin(req);
  if (guard.error) return guard.error;

  let body: Record<string, unknown>;
  try {
    body = await req.json();
  } catch {
    return NextResponse.json({ error: 'Invalid JSON body' }, { status: 400 });
  }

  const targetType =
    typeof body.targetType === 'string' && body.targetType.trim()
      ? body.targetType.trim().slice(0, 64)
      : 'UPI VPA';
  const target =
    typeof body.target === 'string' ? body.target.trim().slice(0, 255) : '';
  const riskScore =
    typeof body.riskScore === 'number' && Number.isFinite(body.riskScore)
      ? Math.min(100, Math.max(0, Math.round(body.riskScore)))
      : 98;
  const notes =
    typeof body.notes === 'string' ? body.notes.trim().slice(0, 500) : null;

  if (!target) {
    return NextResponse.json({ error: 'Target identifier is required' }, { status: 400 });
  }

  const item = await db.scamBlacklist.upsert({
    where: { target },
    create: {
      targetType,
      target,
      riskScore,
      status: 'Blocked',
      addedBy: guard.ctx.user.email,
      notes,
    },
    update: {
      targetType,
      riskScore,
      status: 'Blocked',
      addedBy: guard.ctx.user.email,
      notes,
    },
  });

  return NextResponse.json({ item }, { status: 201 });
}

export async function PATCH(req: Request) {
  const guard = await requireAdmin(req);
  if (guard.error) return guard.error;

  let body: Record<string, unknown>;
  try {
    body = await req.json();
  } catch {
    return NextResponse.json({ error: 'Invalid JSON body' }, { status: 400 });
  }

  const id = typeof body.id === 'string' ? body.id.trim() : '';
  const status =
    typeof body.status === 'string' && VALID_BLACKLIST_STATUS.has(body.status)
      ? body.status
      : null;

  if (!id || !status) {
    return NextResponse.json(
      { error: 'Valid id and status (Blocked | Investigating | Removed) required' },
      { status: 400 }
    );
  }

  try {
    const item = await db.scamBlacklist.update({
      where: { id },
      data: { status },
    });
    return NextResponse.json({ item }, { status: 200 });
  } catch {
    return NextResponse.json({ error: 'Blacklist entry not found' }, { status: 404 });
  }
}
