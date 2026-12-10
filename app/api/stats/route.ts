import { NextResponse } from 'next/server';
import { getCurrentUser } from '@/lib/auth';
import { getDb, type DbTripRow } from '@/lib/db';
import { computeStats, rowToTrip } from '@/lib/trips';

export const runtime = 'nodejs';

export async function GET() {
  const user = await getCurrentUser();
  if (!user) return NextResponse.json({ error: 'Non authentifié.' }, { status: 401 });

  const rows = getDb()
    .prepare('SELECT * FROM trips WHERE user_id = ?')
    .all(user.id) as unknown as DbTripRow[];

  return NextResponse.json({ stats: computeStats(rows.map(rowToTrip)) });
}
