import type { DbInstance } from '../types';

const SCHEMA_SQL = `
PRAGMA foreign_keys = ON;

CREATE TABLE IF NOT EXISTS users (
  id TEXT PRIMARY KEY,
  email TEXT NOT NULL UNIQUE,
  display_name TEXT NOT NULL,
  password_hash TEXT NOT NULL,
  created_at TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ', 'now'))
);

CREATE TABLE IF NOT EXISTS encrypted_files (
  id TEXT PRIMARY KEY,
  user_id TEXT NOT NULL,
  original_filename TEXT NOT NULL,
  stored_filename TEXT NOT NULL,
  mime_type TEXT NOT NULL,
  original_size_bytes INTEGER NOT NULL,
  encrypted_size_bytes INTEGER NOT NULL,
  algorithm TEXT NOT NULL DEFAULT 'AES-256-GCM',
  key_fingerprint TEXT NOT NULL,
  source_type TEXT NOT NULL CHECK (source_type IN ('file', 'excel')),
  source_table TEXT,
  created_at TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ', 'now')),
  FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE
);

CREATE TABLE IF NOT EXISTS encrypted_mails (
  id TEXT PRIMARY KEY,
  sender_id TEXT NOT NULL,
  sender_email TEXT NOT NULL,
  recipient_email TEXT NOT NULL,
  subject_label TEXT NOT NULL DEFAULT '[Encrypted Message]',
  encrypted_payload TEXT NOT NULL,
  algorithm TEXT NOT NULL DEFAULT 'AES-256-GCM',
  key_fingerprint TEXT NOT NULL,
  payload_size_bytes INTEGER NOT NULL,
  delivery_mode TEXT NOT NULL CHECK (delivery_mode IN ('local', 'local+smtp')),
  smtp_status TEXT NOT NULL CHECK (smtp_status IN ('skipped', 'sent', 'failed')),
  smtp_error TEXT,
  created_at TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ', 'now')),
  FOREIGN KEY (sender_id) REFERENCES users(id) ON DELETE CASCADE
);

CREATE TABLE IF NOT EXISTS smtp_settings (
  user_id TEXT PRIMARY KEY,
  host TEXT NOT NULL,
  port INTEGER NOT NULL DEFAULT 587,
  secure INTEGER NOT NULL DEFAULT 0,
  username TEXT NOT NULL,
  encrypted_password TEXT NOT NULL,
  from_email TEXT NOT NULL,
  enabled INTEGER NOT NULL DEFAULT 0,
  updated_at TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ', 'now')),
  FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE
);

CREATE TABLE IF NOT EXISTS audit_logs (
  id TEXT PRIMARY KEY,
  user_id TEXT NOT NULL,
  user_email TEXT NOT NULL,
  operation TEXT NOT NULL CHECK (operation IN ('encrypt', 'decrypt')),
  source_type TEXT NOT NULL CHECK (source_type IN ('text', 'file', 'mail', 'excel')),
  artifact_name TEXT NOT NULL,
  size_bytes INTEGER NOT NULL DEFAULT 0,
  algorithm TEXT NOT NULL DEFAULT 'AES-256-GCM',
  key_fingerprint TEXT,
  status TEXT NOT NULL CHECK (status IN ('success', 'failed')),
  error_message TEXT,
  created_at TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ', 'now')),
  FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE
);

CREATE INDEX IF NOT EXISTS idx_encrypted_files_user ON encrypted_files(user_id, source_type, created_at DESC);
CREATE INDEX IF NOT EXISTS idx_encrypted_mails_sender ON encrypted_mails(sender_id, created_at DESC);
CREATE INDEX IF NOT EXISTS idx_encrypted_mails_recipient ON encrypted_mails(recipient_email, created_at DESC);
CREATE INDEX IF NOT EXISTS idx_audit_logs_filters ON audit_logs(operation, source_type, status, created_at DESC);
CREATE INDEX IF NOT EXISTS idx_audit_logs_user ON audit_logs(user_id, created_at DESC);

CREATE TABLE IF NOT EXISTS employees (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  employee_code TEXT NOT NULL UNIQUE,
  full_name TEXT NOT NULL,
  department TEXT NOT NULL,
  role TEXT NOT NULL,
  email TEXT NOT NULL,
  salary_usd INTEGER NOT NULL,
  hired_date TEXT NOT NULL
);

CREATE TABLE IF NOT EXISTS financial_transactions (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  tx_ref TEXT NOT NULL UNIQUE,
  account_name TEXT NOT NULL,
  category TEXT NOT NULL,
  amount_usd REAL NOT NULL,
  currency TEXT NOT NULL DEFAULT 'USD',
  status TEXT NOT NULL,
  tx_date TEXT NOT NULL
);

CREATE TABLE IF NOT EXISTS inventory_items (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  sku TEXT NOT NULL UNIQUE,
  item_name TEXT NOT NULL,
  warehouse TEXT NOT NULL,
  quantity INTEGER NOT NULL,
  unit_price_usd REAL NOT NULL,
  updated_at TEXT NOT NULL
);
`;

export function applySchema(db: DbInstance): void {
  db.exec(SCHEMA_SQL);
}
