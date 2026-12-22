import { DatabaseSync } from 'node:sqlite';
import { mkdirSync } from 'node:fs';
import { join } from 'node:path';

export function openDb(dir: string) {
  for (const d of ['media', 'builds', 'tmp']) mkdirSync(join(dir, d), { recursive: true });
  const db = new DatabaseSync(join(dir, 'gamepass.db'));
  db.exec(`
    PRAGMA journal_mode = WAL; PRAGMA foreign_keys = ON; PRAGMA busy_timeout = 4000;
    CREATE TABLE IF NOT EXISTS users (
      id INTEGER PRIMARY KEY, name TEXT NOT NULL, email TEXT NOT NULL, email_key TEXT NOT NULL UNIQUE, pass TEXT NOT NULL,
      balance INTEGER NOT NULL CHECK (balance >= 0), studio TEXT, created_at INTEGER NOT NULL);
    CREATE UNIQUE INDEX IF NOT EXISTS users_studio ON users (studio COLLATE NOCASE) WHERE studio IS NOT NULL;
    CREATE TABLE IF NOT EXISTS sessions (token TEXT PRIMARY KEY, user_id INTEGER NOT NULL REFERENCES users ON DELETE CASCADE, expires INTEGER NOT NULL);
    CREATE TABLE IF NOT EXISTS games (
      id INTEGER PRIMARY KEY, slug TEXT NOT NULL UNIQUE, dev_id INTEGER NOT NULL REFERENCES users, title TEXT NOT NULL,
      short TEXT NOT NULL DEFAULT '', description TEXT NOT NULL DEFAULT '', genres TEXT NOT NULL DEFAULT '[]', platforms TEXT NOT NULL DEFAULT '[]',
      price INTEGER NOT NULL DEFAULT 0 CHECK (price >= 0), version TEXT NOT NULL DEFAULT '1.0', status TEXT NOT NULL DEFAULT 'draft', cover TEXT,
      build TEXT, build_name TEXT, build_size INTEGER, web_root TEXT, released_at INTEGER, updated_at INTEGER NOT NULL);
    CREATE TABLE IF NOT EXISTS shots (id INTEGER PRIMARY KEY, game_id INTEGER NOT NULL REFERENCES games ON DELETE CASCADE, file TEXT NOT NULL);
    CREATE TABLE IF NOT EXISTS purchases (
      user_id INTEGER NOT NULL REFERENCES users, game_id INTEGER NOT NULL REFERENCES games, price INTEGER NOT NULL, at INTEGER NOT NULL, PRIMARY KEY (user_id, game_id));
    CREATE INDEX IF NOT EXISTS purchases_game ON purchases (game_id);
    CREATE TABLE IF NOT EXISTS ledger (id INTEGER PRIMARY KEY, user_id INTEGER NOT NULL REFERENCES users, kind TEXT NOT NULL, amount INTEGER NOT NULL, game_id INTEGER REFERENCES games ON DELETE SET NULL, at INTEGER NOT NULL);
    CREATE INDEX IF NOT EXISTS ledger_user ON ledger (user_id, id);
  `);
  return db;
}
export type Db = DatabaseSync;

/** node:sqlite eşzamanlı çalışır; işlem içinde await kullanılmadığı sürece yarış olmaz. */
export function tx<T>(db: Db, fn: () => T): T {
  db.exec('BEGIN IMMEDIATE');
  try { const r = fn(); db.exec('COMMIT'); return r; } catch (e) { db.exec('ROLLBACK'); throw e; }
}
