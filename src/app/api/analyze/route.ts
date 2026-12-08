import { NextResponse } from 'next/server';
import { getAuthenticatedAppUser } from '@/lib/auth';
import { db } from '@/lib/db';
import { calculateDynamicThreatAnalysis, type AnalysisChannel } from '@/lib/nlp';

export const dynamic = 'force-dynamic';

const CHANNEL_ENDPOINTS: Record<AnalysisChannel, { path: string; field: 'message' | 'transcript' }> = {
  SMS: { path: '/analyze/sms', field: 'message' },
  WhatsApp: { path: '/analyze/whatsapp', field: 'message' },
  Call: { path: '/analyze/call', field: 'transcript' },
};

export async function POST(req: Request) {
  let body: Record<string, unknown>;
  try {
    body = await req.json();
  } catch {
    return NextResponse.json({ error: 'Invalid JSON body' }, { status: 400 });
  }

  const rawType = typeof body.type === 'string' ? body.type : 'SMS';
  const type: AnalysisChannel =
    rawType === 'WhatsApp' || rawType === 'Call' ? rawType : 'SMS';
  const text = typeof body.text === 'string' ? body.text.trim() : '';

  if (!text || text.length > 5000) {
    return NextResponse.json(
      { error: 'Text input must be between 1 and 5000 characters' },
      { status: 400 }
    );
  }

  let result = calculateDynamicThreatAnalysis(text, type);
  let engine: 'fastapi-gemini' | 'server-nlp-fallback' = 'server-nlp-fallback';

  const backendUrl = process.env.BACKEND_URL?.trim();
  const internalToken = process.env.INTERNAL_SERVICE_TOKEN?.trim();

  if (backendUrl && process.env.NODE_ENV !== 'test') {
    const endpoint = CHANNEL_ENDPOINTS[type];
    try {
      const upstream = await fetch(`${backendUrl.replace(/\/$/, '')}${endpoint.path}`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          ...(internalToken ? { 'X-Internal-Service-Token': internalToken } : {}),
        },
        body: JSON.stringify({ [endpoint.field]: text }),
        signal: AbortSignal.timeout(8000),
      });

      if (upstream.ok) {
        const data = (await upstream.json()) as {
          riskScore: number;
          riskLevel: 'High Risk' | 'Medium Risk' | 'Low Risk' | 'Safe';
          scamCategory?: string;
          confidence?: number;
          reasons?: string[];
          safetyAdvice?: string[];
          summary?: string;
        };
        result = {
          riskScore: data.riskScore,
          riskLevel: data.riskLevel,
          scamCategory: data.scamCategory || 'AI Threat Inspection',
          confidence: data.confidence ?? 98.5,
          reasons: Array.isArray(data.reasons) ? data.reasons : result.reasons,
          recommendedActions: Array.isArray(data.safetyAdvice)
            ? data.safetyAdvice
            : result.recommendedActions,
          safetyAdvice: Array.isArray(data.safetyAdvice)
            ? data.safetyAdvice
            : result.safetyAdvice,
          summary: data.summary || result.summary,
        };
        engine = 'fastapi-gemini';
      }
    } catch {
      // Graceful fallback to deterministic server NLP engine
    }
  }

  // Persist to user's history if authenticated
  const ctx = await getAuthenticatedAppUser(req);
  if (ctx) {
    await db.analysisHistory
      .create({
        data: {
          userId: ctx.user.id,
          type,
          inputContent: text,
          riskScore: result.riskScore,
          riskLevel: result.riskLevel,
          scamCategory: result.scamCategory,
          confidence: result.confidence,
          reasons: result.reasons,
          safetyAdvice: result.safetyAdvice,
          summary: result.summary,
        },
      })
      .catch(() => {});
  }

  return NextResponse.json(
    {
      ...result,
      engine,
    },
    { status: 200 }
  );
}
