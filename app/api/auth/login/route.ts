import { NextResponse } from 'next/server';
import { getDb, type DbUserRow } from '@/lib/db';
import { createSession, SESSION_COOKIE, sessionCookieOptions, verifyPassword } from '@/lib/auth';

export const runtime = 'nodejs';

export async function POST(req: Request) {
  let body: Record<string, unknown>;
  try {
    body = (await req.json()) as Record<string, unknown>;
  } catch {
    return NextResponse.json({ error: 'Requête invalide.' }, { status: 400 });
  }

  const email = String(body.email ?? '').trim().toLowerCase();
  const password = String(body.password ?? '');
  if (!email || !password) {
    return NextResponse.json({ error: 'Adresse e-mail et mot de passe requis.' }, { status: 400 });
  }

  const row = getDb()
    .prepare('SELECT id, email, name, password_hash FROM users WHERE email = ?')
    .get(email) as DbUserRow | undefined;

  if (!row || !verifyPassword(password, row.password_hash)) {
    return NextResponse.json({ error: 'Adresse e-mail ou mot de passe incorrect.' }, { status: 401 });
  }

  const token = createSession(row.id);
  const res = NextResponse.json({ user: { id: row.id, email: row.email, name: row.name } });
  res.cookies.set(SESSION_COOKIE, token, sessionCookieOptions());
  return res;
}
