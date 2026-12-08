import { NextResponse } from 'next/server';
import { checkDatabaseHealth } from '@/lib/db';

export const dynamic = 'force-dynamic';

export async function GET() {
  const dbHealth = await checkDatabaseHealth();
  return NextResponse.json(
    {
      status: 'ok',
      service: 'SafeBank AI Web & API',
      version: '1.2.0',
      dbMode: dbHealth.mode,
      dbConnected: dbHealth.connected,
      timestamp: new Date().toISOString(),
    },
    { status: 200 }
  );
}
