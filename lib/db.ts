import { DatabaseSync } from 'node:sqlite';
import { mkdirSync } from 'node:fs';
import path from 'node:path';

export interface DbUserRow {
  id: string;
  email: string;
  name: string;
  password_hash: string;
  created_at: string;
}

export interface DbTripRow {
  id: string;
  user_id: string;
  network: string;
  from_id: string;
  from_name: string;
  to_id: string;
  to_name: string;
  date: string | null;
  train_type: string;
  line_name: string | null;
  distance_km: number;
  path: string;
  created_at: string;
}

declare global {
  // eslint-disable-next-line no-var
  var __railhunterDb: DatabaseSync | undefined;
}

function createDb() {
  const dbPath = process.env.RAILHUNTER_DB ?? path.join(process.cwd(), 'data', 'rail.db');
  mkdirSync(path.dirname(dbPath), { recursive: true });
  const db = new DatabaseSync(dbPath);
  db.exec('PRAGMA journal_mode = WAL');
  db.exec('PRAGMA foreign_keys = ON');
  db.exec(`
    CREATE TABLE IF NOT EXISTS users (
      id TEXT PRIMARY KEY,
      email TEXT NOT NULL UNIQUE,
      name TEXT NOT NULL,
      password_hash TEXT NOT NULL,
      created_at TEXT NOT NULL
    );

    CREATE TABLE IF NOT EXISTS sessions (
      token_hash TEXT PRIMARY KEY,
      user_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
      created_at TEXT NOT NULL,
      expires_at TEXT NOT NULL
    );

    CREATE TABLE IF NOT EXISTS trips (
      id TEXT PRIMARY KEY,
      user_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
      from_id TEXT NOT NULL,
      from_name TEXT NOT NULL,
      to_id TEXT NOT NULL,
      to_name TEXT NOT NULL,
      date TEXT,
      train_type TEXT NOT NULL,
      distance_km REAL NOT NULL,
      path TEXT NOT NULL,
      created_at TEXT NOT NULL
    );

    CREATE INDEX IF NOT EXISTS trips_user_idx ON trips(user_id, created_at DESC);
    CREATE INDEX IF NOT EXISTS sessions_user_idx ON sessions(user_id);
  `);

  // Migrate existing schema if missing columns
  const cols = (db.prepare('PRAGMA table_info(trips)').all() as { name: string }[]).map((c) => c.name);
  if (!cols.includes('network')) {
    db.exec(`ALTER TABLE trips ADD COLUMN network TEXT NOT NULL DEFAULT 'national'`);
  }
  if (!cols.includes('line_name')) {
    db.exec(`ALTER TABLE trips ADD COLUMN line_name TEXT`);
  }
  db.exec(`UPDATE trips SET network = 'idf' WHERE train_type = 'Île-de-France'`);

  return db;
}

export function getDb(): DatabaseSync {
  if (!globalThis.__railhunterDb) globalThis.__railhunterDb = createDb();
  return globalThis.__railhunterDb;
}
