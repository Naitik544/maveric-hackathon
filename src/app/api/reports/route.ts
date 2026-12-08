import { NextResponse } from 'next/server';
import { getAuthenticatedAppUser } from '@/lib/auth';
import { db } from '@/lib/db';

export const dynamic = 'force-dynamic';

export async function GET(req: Request) {
  const ctx = await getAuthenticatedAppUser(req);
  if (!ctx) {
    return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
  }

  const reports = await db.scamReport.findMany({
    where: { userId: ctx.user.id },
    orderBy: { createdAt: 'desc' },
    take: 100,
  });

  return NextResponse.json({ items: reports }, { status: 200 });
}

export async function POST(req: Request) {
  const ctx = await getAuthenticatedAppUser(req);
  if (!ctx) {
    return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
  }

  let body: Record<string, unknown>;
  try {
    body = await req.json();
  } catch {
    return NextResponse.json({ error: 'Invalid JSON body' }, { status: 400 });
  }

  const scamType =
    typeof body.scamType === 'string' ? body.scamType.trim().slice(0, 120) : '';
  const targetIdentifier =
    typeof body.targetIdentifier === 'string'
      ? body.targetIdentifier.trim().slice(0, 255)
      : '';
  const description =
    typeof body.description === 'string' ? body.description.trim().slice(0, 2000) : '';
  const screenshotUrl =
    typeof body.screenshotUrl === 'string' && /^https?:\/\//i.test(body.screenshotUrl.trim())
      ? body.screenshotUrl.trim().slice(0, 512)
      : null;

  if (!scamType || !targetIdentifier || !description) {
    return NextResponse.json(
      { error: 'scamType, targetIdentifier, and description are required' },
      { status: 400 }
    );
  }

  const created = await db.scamReport.create({
    data: {
      userId: ctx.user.id,
      scamType,
      targetIdentifier,
      description,
      screenshotUrl,
      status: 'Pending Review',
    },
  });

  // Best-effort forward to FastAPI internal threat intelligence endpoint if configured
  const backendUrl = process.env.BACKEND_URL?.trim();
  const internalToken = process.env.INTERNAL_SERVICE_TOKEN?.trim();
  if (backendUrl && !backendUrl.includes('localhost:8000') && process.env.NODE_ENV !== 'test') {
    fetch(`${backendUrl.replace(/\/$/, '')}/report-scam`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        ...(internalToken ? { 'X-Internal-Service-Token': internalToken } : {}),
      },
      body: JSON.stringify({
        scam_type: scamType,
        scammer_contact: targetIdentifier,
        description,
      }),
      signal: AbortSignal.timeout(4000),
    }).catch(() => {});
  }

  return NextResponse.json({ item: created }, { status: 201 });
}
