import { NextResponse } from 'next/server';
import { getDb, type DbTripRow, type DbUserRow } from '@/lib/db';
import { rowToTrip } from '@/lib/trips';

export const runtime = 'nodejs';

export async function GET(
  _req: Request,
  { params }: { params: Promise<{ id: string }> },
) {
  const { id } = await params;
  const db = getDb();

  const user = db.prepare('SELECT id, name FROM users WHERE id = ?').get(id) as unknown as DbUserRow | undefined;
  if (!user) {
    return NextResponse.json({ error: 'Utilisateur introuvable.' }, { status: 404 });
  }

  const rows = db
    .prepare('SELECT * FROM trips WHERE user_id = ? ORDER BY (date IS NULL), date DESC, created_at DESC')
    .all(id) as unknown as DbTripRow[];

  const trips = rows.map(rowToTrip);

  return NextResponse.json({
    user: { id: user.id, name: user.name },
    trips,
  });
}
