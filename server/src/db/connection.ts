import fs from 'fs';
import path from 'path';
import Database from 'better-sqlite3';
import type { DbInstance } from '../types';

let defaultDb: DbInstance | null = null;

export function createDatabase(dbPath: string): DbInstance {
  if (dbPath !== ':memory:') {
    const dir = path.dirname(dbPath);
    fs.mkdirSync(dir, { recursive: true });
  }
  const db = new Database(dbPath);
  if (dbPath !== ':memory:') {
    db.pragma('journal_mode = WAL');
  }
  db.pragma('foreign_keys = ON');
  return db;
}

export function getDatabase(dbPath?: string): DbInstance {
  if (!defaultDb) {
    if (!dbPath) {
      throw new Error('Database path is required for initial connection');
    }
    defaultDb = createDatabase(dbPath);
  }
  return defaultDb;
}

export function closeDatabase(): void {
  if (defaultDb) {
    defaultDb.close();
    defaultDb = null;
  }
}
