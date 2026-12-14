import crypto from 'crypto';
import fs from 'fs';
import path from 'path';
import ExcelJS from 'exceljs';
import { ALGORITHM, decryptBuffer, encryptBuffer } from '../crypto/cipher';
import { AppError } from '../middleware/errorHandler';
import type { AuthUser, DbInstance, FileRecord, RdbmsTableInfo } from '../types';
import { recordAudit } from './auditService';

export const XLSX_MIME_TYPE =
  'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet';

const ALLOWED_TABLES = ['employees', 'financial_transactions', 'inventory_items'] as const;
type AllowedTable = (typeof ALLOWED_TABLES)[number];

const ALLOWED_TABLE_SET = new Set<string>(ALLOWED_TABLES);
const RESTRICTED_TABLES = new Set<string>([
  'users',
  'encrypted_files',
  'encrypted_mails',
  'smtp_settings',
  'audit_logs',
]);

export interface EncryptedFileRow {
  id: string;
  user_id: string;
  original_filename: string;
  stored_filename: string;
  mime_type: string;
  original_size_bytes: number;
  encrypted_size_bytes: number;
  algorithm: string;
  key_fingerprint: string;
  source_type: 'file' | 'excel';
  source_table: string | null;
  created_at: string;
}

export function mapEncryptedFileRow(row: EncryptedFileRow): FileRecord {
  return {
    id: row.id,
    originalFilename: row.original_filename,
    mimeType: row.mime_type,
    originalSizeBytes: row.original_size_bytes,
    encryptedSizeBytes: row.encrypted_size_bytes,
    algorithm: row.algorithm,
    keyFingerprint: row.key_fingerprint,
    sourceType: row.source_type,
    sourceTable: row.source_table,
    createdAt: row.created_at,
  };
}

export function assertAllowedTable(tableName: string): AllowedTable {
  if (ALLOWED_TABLE_SET.has(tableName)) {
    return tableName as AllowedTable;
  }
  if (RESTRICTED_TABLES.has(tableName) || tableName.startsWith('sqlite_')) {
    throw new AppError(403, 'FORBIDDEN', `Access to table "${tableName}" is restricted`);
  }
  throw new AppError(404, 'NOT_FOUND', `Table "${tableName}" does not exist`);
}

function getTableColumns(db: DbInstance, tableName: AllowedTable): string[] {
  const rows = db
    .prepare<[], { name: string }>(`PRAGMA table_info("${tableName}")`)
    .all();
  return rows.map((r) => r.name);
}

function getTableRowCount(db: DbInstance, tableName: AllowedTable): number {
  const row = db
    .prepare<[], { total: number }>(`SELECT COUNT(*) AS total FROM "${tableName}"`)
    .get()!;
  return row.total;
}

export function listAllowedTables(db: DbInstance): RdbmsTableInfo[] {
  return ALLOWED_TABLES.map((name) => ({
    name,
    rowCount: getTableRowCount(db, name),
    columns: getTableColumns(db, name),
  }));
}

export function previewTable(
  db: DbInstance,
  tableName: string,
  limitInput?: number
): {
  tableName: AllowedTable;
  columns: string[];
  rows: Array<Record<string, unknown>>;
  totalRows: number;
} {
  const validTable = assertAllowedTable(tableName);
  const parsedLimit = Number(limitInput ?? 50);
  const limit = Number.isFinite(parsedLimit)
    ? Math.min(Math.max(Math.floor(parsedLimit), 1), 200)
    : 50;

  const columns = getTableColumns(db, validTable);
  const totalRows = getTableRowCount(db, validTable);
  const rows = db
    .prepare<[number], Record<string, unknown>>(`SELECT * FROM "${validTable}" LIMIT ?`)
    .all(limit);

  return {
    tableName: validTable,
    columns,
    rows,
    totalRows,
  };
}

function sanitizeFilenamePrefix(prefix: string | undefined, fallback: string): string {
  const candidate = (prefix || fallback).trim().replace(/[^a-zA-Z0-9_-]/g, '_');
  return candidate.length > 0 ? candidate : fallback;
}

export async function exportAndEncryptTable(
  db: DbInstance,
  storageDir: string,
  user: AuthUser,
  tableName: string,
  passphrase: string,
  filenamePrefix?: string
): Promise<FileRecord> {
  const validTable = assertAllowedTable(tableName);
  if (!passphrase) {
    throw new AppError(400, 'VALIDATION_ERROR', 'Passphrase is required', {
      field: 'passphrase',
    });
  }

  const columns = getTableColumns(db, validTable);
  const rows = db
    .prepare<[], Record<string, unknown>>(`SELECT * FROM "${validTable}"`)
    .all();

  const workbook = new ExcelJS.Workbook();
  workbook.creator = 'Cipher Vault';
  workbook.created = new Date();
  const sheet = workbook.addWorksheet(validTable);
  sheet.columns = columns.map((col) => ({
    header: col,
    key: col,
    width: Math.max(col.length + 4, 18),
  }));
  sheet.addRows(rows);

  const rawBuffer = await workbook.xlsx.writeBuffer();
  const xlsxBuffer = Buffer.from(rawBuffer);

  const encrypted = encryptBuffer(xlsxBuffer, passphrase);
  const id = crypto.randomUUID();
  const dateStamp = new Date().toISOString().slice(0, 10);
  const safePrefix = sanitizeFilenamePrefix(filenamePrefix, validTable);
  const originalFilename = `${safePrefix}_${dateStamp}.xlsx`;
  const storedFilename = `${id}.xlsx.enc`;

  fs.mkdirSync(storageDir, { recursive: true });
  fs.writeFileSync(path.join(storageDir, storedFilename), encrypted.encryptedBuffer);

  db.prepare(
    `INSERT INTO encrypted_files (
      id, user_id, original_filename, stored_filename, mime_type,
      original_size_bytes, encrypted_size_bytes, algorithm, key_fingerprint,
      source_type, source_table
    ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`
  ).run(
    id,
    user.id,
    originalFilename,
    storedFilename,
    XLSX_MIME_TYPE,
    encrypted.originalSizeBytes,
    encrypted.encryptedSizeBytes,
    ALGORITHM,
    encrypted.keyFingerprint,
    'excel',
    validTable
  );

  recordAudit(db, {
    userId: user.id,
    userEmail: user.email,
    operation: 'encrypt',
    sourceType: 'excel',
    artifactName: originalFilename,
    sizeBytes: encrypted.originalSizeBytes,
    algorithm: ALGORITHM,
    keyFingerprint: encrypted.keyFingerprint,
    status: 'success',
  });

  const inserted = db
    .prepare<[string], EncryptedFileRow>('SELECT * FROM encrypted_files WHERE id = ?')
    .get(id)!;
  return mapEncryptedFileRow(inserted);
}

export function listExcelExports(db: DbInstance, userId: string): FileRecord[] {
  const rows = db
    .prepare<[string], EncryptedFileRow>(
      "SELECT * FROM encrypted_files WHERE user_id = ? AND source_type = 'excel' ORDER BY created_at DESC, rowid DESC"
    )
    .all(userId);
  return rows.map(mapEncryptedFileRow);
}

export function decryptStoredExcelExport(
  db: DbInstance,
  storageDir: string,
  user: AuthUser,
  exportId: string,
  passphrase: string
): { buffer: Buffer; originalFilename: string } {
  if (!passphrase) {
    throw new AppError(400, 'VALIDATION_ERROR', 'Passphrase is required', {
      field: 'passphrase',
    });
  }

  const row = db
    .prepare<[string], EncryptedFileRow>('SELECT * FROM encrypted_files WHERE id = ?')
    .get(exportId);

  if (!row || row.source_type !== 'excel') {
    throw new AppError(404, 'NOT_FOUND', 'Encrypted Excel export not found');
  }

  if (row.user_id !== user.id) {
    throw new AppError(403, 'FORBIDDEN', 'You do not have access to this export');
  }

  const filePath = path.join(storageDir, row.stored_filename);
  if (!fs.existsSync(filePath)) {
    throw new AppError(404, 'NOT_FOUND', 'Encrypted Excel artifact missing from storage');
  }

  const encryptedBuffer = fs.readFileSync(filePath);
  try {
    const decrypted = decryptBuffer(encryptedBuffer, passphrase);
    recordAudit(db, {
      userId: user.id,
      userEmail: user.email,
      operation: 'decrypt',
      sourceType: 'excel',
      artifactName: row.original_filename,
      sizeBytes: decrypted.plainSizeBytes,
      algorithm: ALGORITHM,
      keyFingerprint: decrypted.keyFingerprint,
      status: 'success',
    });

    return {
      buffer: decrypted.plainBuffer,
      originalFilename: row.original_filename,
    };
  } catch (err) {
    const errorMessage =
      err instanceof Error ? err.message : 'Invalid passphrase or corrupted ciphertext';

    recordAudit(db, {
      userId: user.id,
      userEmail: user.email,
      operation: 'decrypt',
      sourceType: 'excel',
      artifactName: row.original_filename,
      sizeBytes: row.encrypted_size_bytes,
      algorithm: ALGORITHM,
      keyFingerprint: null,
      status: 'failed',
      errorMessage,
    });

    throw new AppError(400, 'DECRYPTION_FAILED', 'Invalid passphrase or corrupted ciphertext');
  }
}

export function decryptUploadedExcel(
  db: DbInstance,
  user: AuthUser,
  uploadedBuffer: Buffer,
  uploadedOriginalName: string,
  passphrase: string
): { buffer: Buffer; restoredFilename: string } {
  if (!passphrase) {
    throw new AppError(400, 'VALIDATION_ERROR', 'Passphrase is required', {
      field: 'passphrase',
    });
  }

  const base = path.basename(uploadedOriginalName || 'export.xlsx.enc');
  let restoredFilename = base.toLowerCase().endsWith('.enc') ? base.slice(0, -4) : base;
  if (!restoredFilename) {
    restoredFilename = 'restored.xlsx';
  } else if (!restoredFilename.toLowerCase().endsWith('.xlsx')) {
    restoredFilename = `${restoredFilename}.xlsx`;
  }

  try {
    const decrypted = decryptBuffer(uploadedBuffer, passphrase);
    recordAudit(db, {
      userId: user.id,
      userEmail: user.email,
      operation: 'decrypt',
      sourceType: 'excel',
      artifactName: restoredFilename,
      sizeBytes: decrypted.plainSizeBytes,
      algorithm: ALGORITHM,
      keyFingerprint: decrypted.keyFingerprint,
      status: 'success',
    });

    return {
      buffer: decrypted.plainBuffer,
      restoredFilename,
    };
  } catch (err) {
    const errorMessage =
      err instanceof Error ? err.message : 'Invalid passphrase or corrupted ciphertext';

    recordAudit(db, {
      userId: user.id,
      userEmail: user.email,
      operation: 'decrypt',
      sourceType: 'excel',
      artifactName: base,
      sizeBytes: uploadedBuffer.length,
      algorithm: ALGORITHM,
      keyFingerprint: null,
      status: 'failed',
      errorMessage,
    });

    throw new AppError(400, 'DECRYPTION_FAILED', 'Invalid passphrase or corrupted ciphertext');
  }
}
