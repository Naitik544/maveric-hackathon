import { NextResponse } from 'next/server';
import { getAuthenticatedAppUser } from '@/lib/auth';
import { db } from '@/lib/db';

export const dynamic = 'force-dynamic';

const VALID_REPORT_STATUS = new Set([
  'Pending Review',
  'Verified',
  'Blocked',
  'Forwarded to 1930',
  'Dismissed',
]);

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

  const items = await db.scamReport.findMany({
    include: {
      user: {
        select: { name: true, email: true, city: true },
      },
    },
    orderBy: { createdAt: 'desc' },
    take: 200,
  });

  return NextResponse.json({ items }, { status: 200 });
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
    typeof body.status === 'string' && VALID_REPORT_STATUS.has(body.status)
      ? body.status
      : null;

  if (!id || !status) {
    return NextResponse.json(
      { error: 'Valid report id and status are required' },
      { status: 400 }
    );
  }

  try {
    const updated = await db.scamReport.update({
      where: { id },
      data: { status },
    });

    if (status === 'Blocked' && updated.targetIdentifier) {
      await db.scamBlacklist.upsert({
        where: { target: updated.targetIdentifier },
        create: {
          targetType: updated.scamType,
          target: updated.targetIdentifier,
          riskScore: 98,
          status: 'Blocked',
          addedBy: guard.ctx.user.email,
          notes: `Blocked from report ${updated.id}`,
        },
        update: {
          status: 'Blocked',
          addedBy: guard.ctx.user.email,
        },
      });
    }

    return NextResponse.json({ item: updated }, { status: 200 });
  } catch {
    return NextResponse.json({ error: 'Scam report not found' }, { status: 404 });
  }
}
