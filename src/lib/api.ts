import type { ScamAnalysis } from '@/data/mockData';
import {
  calculateDynamicThreatAnalysis,
  type AnalysisChannel,
  type DetailedThreatAnalysis,
} from '@/lib/nlp';

export interface ApiAnalysisResponse {
  riskScore: number;
  riskLevel: 'High Risk' | 'Medium Risk' | 'Low Risk' | 'Safe';
  scamCategory: string;
  confidence: number;
  reasons: string[];
  safetyAdvice: string[];
  summary: string;
}

export { calculateDynamicThreatAnalysis };

async function analyzeViaServer(
  type: AnalysisChannel,
  text: string
): Promise<DetailedThreatAnalysis> {
  try {
    const res = await fetch('/api/analyze', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ type, text }),
    });

    if (!res.ok) {
      throw new Error(`API error: ${res.status}`);
    }

    const data = (await res.json()) as ApiAnalysisResponse & {
      recommendedActions?: string[];
    };

    const actions = Array.isArray(data.safetyAdvice)
      ? data.safetyAdvice
      : Array.isArray(data.recommendedActions)
      ? data.recommendedActions
      : [];

    return {
      riskScore: data.riskScore,
      riskLevel: data.riskLevel,
      scamCategory: data.scamCategory || 'AI Threat Inspection',
      confidence: data.confidence ?? 98.5,
      reasons: Array.isArray(data.reasons) ? data.reasons : [],
      recommendedActions: actions,
      safetyAdvice: actions,
      summary: data.summary,
    };
  } catch (error) {
    console.warn(
      '[SafeBank AI] Server analysis unavailable, using client NLP threat engine.',
      error
    );
    return calculateDynamicThreatAnalysis(text, type);
  }
}

export async function analyzeSMS(message: string): Promise<ScamAnalysis> {
  return analyzeViaServer('SMS', message);
}

export async function analyzeWhatsApp(message: string): Promise<ScamAnalysis> {
  return analyzeViaServer('WhatsApp', message);
}

export async function analyzeCall(transcript: string): Promise<ScamAnalysis> {
  return analyzeViaServer('Call', transcript);
}
