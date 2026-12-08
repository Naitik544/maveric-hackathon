import { NextResponse } from 'next/server';
import { getAuthenticatedAppUser } from '@/lib/auth';
import { db } from '@/lib/db';

export const dynamic = 'force-dynamic';

export async function GET() {
  const feedbacks = await db.userFeedback.findMany({
    orderBy: { createdAt: 'desc' },
    take: 50,
  });
  return NextResponse.json({ items: feedbacks }, { status: 200 });
}

export async function POST(req: Request) {
  const ctx = await getAuthenticatedAppUser(req);
  if (!ctx) {
    return NextResponse.json(
      { error: 'Sign in required to submit verified community feedback' },
      { status: 401 }
    );
  }

  let body: Record<string, unknown>;
  try {
    body = await req.json();
  } catch {
    return NextResponse.json({ error: 'Invalid JSON body' }, { status: 400 });
  }

  const name =
    typeof body.name === 'string' && body.name.trim()
      ? body.name.trim().slice(0, 120)
      : ctx.user.name || 'SafeBank Member';
  const location =
    typeof body.location === 'string' && body.location.trim()
      ? body.location.trim().slice(0, 120)
      : ctx.user.city || 'India';
  const category =
    typeof body.category === 'string' && body.category.trim()
      ? body.category.trim().slice(0, 120)
      : 'SMS Phishing Shield';
  const comment =
    typeof body.comment === 'string' ? body.comment.trim().slice(0, 1500) : '';
  const ratingRaw = typeof body.rating === 'number' ? Math.round(body.rating) : 5;
  const rating = Math.min(5, Math.max(1, ratingRaw));

  if (!comment || comment.length < 3) {
    return NextResponse.json(
      { error: 'Feedback comment must be at least 3 characters' },
      { status: 400 }
    );
  }

  const created = await db.userFeedback.create({
    data: {
      userId: ctx.user.id,
      name,
      location,
      rating,
      category,
      comment,
      verified: true,
    },
  });

  return NextResponse.json({ item: created }, { status: 201 });
}
