import { NextResponse } from 'next/server';
import { getAuthenticatedAppUser } from '@/lib/auth';
import { db } from '@/lib/db';

export const dynamic = 'force-dynamic';

const VALID_TYPES = new Set(['SMS', 'WhatsApp', 'Call']);
const VALID_RISK_LEVELS = new Set(['High Risk', 'Medium Risk', 'Low Risk', 'Safe']);

export async function GET(req: Request) {
  const ctx = await getAuthenticatedAppUser(req);
  if (!ctx) {
    return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
  }

  const records = await db.analysisHistory.findMany({
    where: { userId: ctx.user.id },
    orderBy: { createdAt: 'desc' },
    take: 100,
  });

  return NextResponse.json({ items: records }, { status: 200 });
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

  const type = typeof body.type === 'string' && VALID_TYPES.has(body.type) ? body.type : null;
  const inputContent = typeof body.inputContent === 'string' ? body.inputContent.trim() : '';
  const riskScore = typeof body.riskScore === 'number' ? Math.round(body.riskScore) : NaN;
  const riskLevel =
    typeof body.riskLevel === 'string' && VALID_RISK_LEVELS.has(body.riskLevel)
      ? body.riskLevel
      : 'Safe';
  const scamCategory =
    typeof body.scamCategory === 'string' && body.scamCategory.trim()
      ? body.scamCategory.trim().slice(0, 120)
      : 'General Scan';
  const confidence =
    typeof body.confidence === 'number' && Number.isFinite(body.confidence)
      ? Math.min(100, Math.max(0, body.confidence))
      : 98.5;
  const reasons = Array.isArray(body.reasons)
    ? body.reasons.filter((r): r is string => typeof r === 'string').slice(0, 20)
    : [];
  const safetyAdvice = Array.isArray(body.safetyAdvice)
    ? body.safetyAdvice.filter((a): a is string => typeof a === 'string').slice(0, 20)
    : [];
  const summary =
    typeof body.summary === 'string' && body.summary.trim()
      ? body.summary.trim().slice(0, 1000)
      : 'Threat inspection completed.';

  if (!type || !inputContent || inputContent.length > 5000 || Number.isNaN(riskScore)) {
    return NextResponse.json(
      { error: 'Valid type, inputContent (1..5000 chars), and riskScore are required' },
      { status: 400 }
    );
  }

  const created = await db.analysisHistory.create({
    data: {
      userId: ctx.user.id,
      type,
      inputContent: inputContent.slice(0, 5000),
      riskScore: Math.min(100, Math.max(0, riskScore)),
      riskLevel,
      scamCategory,
      confidence,
      reasons,
      safetyAdvice,
      summary,
    },
  });

  return NextResponse.json({ item: created }, { status: 201 });
}

export async function DELETE(req: Request) {
  const ctx = await getAuthenticatedAppUser(req);
  if (!ctx) {
    return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
  }

  const { searchParams } = new URL(req.url);
  const id = searchParams.get('id')?.trim();
  if (!id) {
    return NextResponse.json({ error: 'Missing history record id' }, { status: 400 });
  }

  const result = await db.analysisHistory.deleteMany({
    where: { id, userId: ctx.user.id },
  });

  if (result.count === 0) {
    return NextResponse.json({ error: 'History record not found' }, { status: 404 });
  }

  return NextResponse.json({ deleted: true, id }, { status: 200 });
}
