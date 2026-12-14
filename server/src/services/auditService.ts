import crypto from 'crypto';
import type {
  AuditLogRecord,
  AuditOperation,
  AuditSourceType,
  AuditStatus,
  DbInstance,
  PaginationMeta,
  SummaryReport,
} from '../types';
import { ALGORITHM } from '../crypto/cipher';
import { AppError } from '../middleware/errorHandler';

const VALID_OPERATIONS = new Set<AuditOperation>(['encrypt', 'decrypt']);
const VALID_SOURCE_TYPES: AuditSourceType[] = ['text', 'file', 'mail', 'excel'];
const VALID_SOURCE_TYPE_SET = new Set<AuditSourceType>(VALID_SOURCE_TYPES);
const VALID_STATUSES = new Set<AuditStatus>(['success', 'failed']);
const DATE_RE = /^\d{4}-\d{2}-\d{2}$/;

export interface RecordAuditInput {
  userId: string;
  userEmail: string;
  operation: AuditOperation;
  sourceType: AuditSourceType;
  artifactName: string;
  sizeBytes: number;
  algorithm?: string;
  keyFingerprint: string | null;
  status: AuditStatus;
  errorMessage?: string | null;
}

export interface AuditFilterParams {
  operation?: string;
  sourceType?: string;
  status?: string;
  from?: string;
  to?: string;
  scope?: string;
  page?: number;
  pageSize?: number;
}

interface AuditLogRow {
  id: string;
  user_id: string;
  user_email: string;
  operation: AuditOperation;
  source_type: AuditSourceType;
  artifact_name: string;
  size_bytes: number;
  algorithm: string;
  key_fingerprint: string | null;
  status: AuditStatus;
  error_message: string | null;
  created_at: string;
}

function mapAuditRow(row: AuditLogRow): AuditLogRecord {
  return {
    id: row.id,
    userId: row.user_id,
    userEmail: row.user_email,
    operation: row.operation,
    sourceType: row.source_type,
    artifactName: row.artifact_name,
    sizeBytes: row.size_bytes,
    algorithm: row.algorithm,
    keyFingerprint: row.key_fingerprint,
    status: row.status,
    errorMessage: row.error_message,
    createdAt: row.created_at,
  };
}

function buildWhereClause(
  currentUserId: string,
  filters: Pick<AuditFilterParams, 'operation' | 'sourceType' | 'status' | 'from' | 'to' | 'scope'>
): { whereSql: string; params: unknown[] } {
  const clauses: string[] = [];
  const params: unknown[] = [];

  if (filters.operation) {
    if (!VALID_OPERATIONS.has(filters.operation as AuditOperation)) {
      throw new AppError(400, 'VALIDATION_ERROR', 'Invalid operation filter', {
        field: 'operation',
        allowed: ['encrypt', 'decrypt'],
      });
    }
    clauses.push('operation = ?');
    params.push(filters.operation);
  }

  if (filters.sourceType) {
    if (!VALID_SOURCE_TYPE_SET.has(filters.sourceType as AuditSourceType)) {
      throw new AppError(400, 'VALIDATION_ERROR', 'Invalid sourceType filter', {
        field: 'sourceType',
        allowed: VALID_SOURCE_TYPES,
      });
    }
    clauses.push('source_type = ?');
    params.push(filters.sourceType);
  }

  if (filters.status) {
    if (!VALID_STATUSES.has(filters.status as AuditStatus)) {
      throw new AppError(400, 'VALIDATION_ERROR', 'Invalid status filter', {
        field: 'status',
        allowed: ['success', 'failed'],
      });
    }
    clauses.push('status = ?');
    params.push(filters.status);
  }

  if (filters.from) {
    if (!DATE_RE.test(filters.from)) {
      throw new AppError(400, 'VALIDATION_ERROR', 'Invalid from date format (expected YYYY-MM-DD)', {
        field: 'from',
      });
    }
    clauses.push('substr(created_at, 1, 10) >= ?');
    params.push(filters.from);
  }

  if (filters.to) {
    if (!DATE_RE.test(filters.to)) {
      throw new AppError(400, 'VALIDATION_ERROR', 'Invalid to date format (expected YYYY-MM-DD)', {
        field: 'to',
      });
    }
    clauses.push('substr(created_at, 1, 10) <= ?');
    params.push(filters.to);
  }

  const scope = filters.scope || 'all';
  if (scope !== 'all' && scope !== 'mine') {
    throw new AppError(400, 'VALIDATION_ERROR', 'Invalid scope filter', {
      field: 'scope',
      allowed: ['mine', 'all'],
    });
  }
  if (scope === 'mine') {
    clauses.push('user_id = ?');
    params.push(currentUserId);
  }

  const whereSql = clauses.length > 0 ? `WHERE ${clauses.join(' AND ')}` : '';
  return { whereSql, params };
}

export function recordAudit(db: DbInstance, input: RecordAuditInput): AuditLogRecord {
  const id = crypto.randomUUID();
  const algorithm = input.algorithm ?? ALGORITHM;
  const errorMessage = input.errorMessage ?? null;

  db.prepare(
    `INSERT INTO audit_logs (
      id, user_id, user_email, operation, source_type,
      artifact_name, size_bytes, algorithm, key_fingerprint, status, error_message
    ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`
  ).run(
    id,
    input.userId,
    input.userEmail,
    input.operation,
    input.sourceType,
    input.artifactName,
    input.sizeBytes,
    algorithm,
    input.keyFingerprint,
    input.status,
    errorMessage
  );

  const inserted = db
    .prepare<[string], AuditLogRow>('SELECT * FROM audit_logs WHERE id = ?')
    .get(id)!;

  return mapAuditRow(inserted);
}

export function queryAuditLogs(
  db: DbInstance,
  currentUserId: string,
  filters: AuditFilterParams
): { logs: AuditLogRecord[]; pagination: PaginationMeta } {
  const { whereSql, params } = buildWhereClause(currentUserId, filters);

  const rawPage = Number(filters.page ?? 1);
  const rawPageSize = Number(filters.pageSize ?? 25);
  const page = Number.isFinite(rawPage) && rawPage >= 1 ? Math.floor(rawPage) : 1;
  const pageSize =
    Number.isFinite(rawPageSize) && rawPageSize >= 1 ? Math.min(Math.floor(rawPageSize), 100) : 25;

  const countRow = db
    .prepare<unknown[], { total: number }>(`SELECT COUNT(*) AS total FROM audit_logs ${whereSql}`)
    .get(...params)!;
  const total = countRow.total;
  const totalPages = total === 0 ? 0 : Math.ceil(total / pageSize);
  const offset = (page - 1) * pageSize;

  const rows = db
    .prepare<unknown[], AuditLogRow>(
      `SELECT * FROM audit_logs ${whereSql} ORDER BY created_at DESC, rowid DESC LIMIT ? OFFSET ?`
    )
    .all(...params, pageSize, offset);

  return {
    logs: rows.map(mapAuditRow),
    pagination: {
      page,
      pageSize,
      total,
      totalPages,
    },
  };
}

export function getSummaryReport(
  db: DbInstance,
  currentUserId: string,
  filters: Pick<AuditFilterParams, 'from' | 'to' | 'scope'>
): SummaryReport {
  const { whereSql, params } = buildWhereClause(currentUserId, filters);

  const totalsRow = db
    .prepare<
      unknown[],
      {
        totalOperations: number;
        encryptions: number;
        decryptions: number;
        succeeded: number;
        failed: number;
        totalBytesProcessed: number;
      }
    >(
      `SELECT
        COUNT(*) AS totalOperations,
        COALESCE(SUM(CASE WHEN operation = 'encrypt' THEN 1 ELSE 0 END), 0) AS encryptions,
        COALESCE(SUM(CASE WHEN operation = 'decrypt' THEN 1 ELSE 0 END), 0) AS decryptions,
        COALESCE(SUM(CASE WHEN status = 'success' THEN 1 ELSE 0 END), 0) AS succeeded,
        COALESCE(SUM(CASE WHEN status = 'failed' THEN 1 ELSE 0 END), 0) AS failed,
        COALESCE(SUM(size_bytes), 0) AS totalBytesProcessed
      FROM audit_logs ${whereSql}`
    )
    .get(...params)!;

  const sourceRows = db
    .prepare<
      unknown[],
      { sourceType: AuditSourceType; encryptions: number; decryptions: number; total: number }
    >(
      `SELECT
        source_type AS sourceType,
        COALESCE(SUM(CASE WHEN operation = 'encrypt' THEN 1 ELSE 0 END), 0) AS encryptions,
        COALESCE(SUM(CASE WHEN operation = 'decrypt' THEN 1 ELSE 0 END), 0) AS decryptions,
        COUNT(*) AS total
      FROM audit_logs ${whereSql}
      GROUP BY source_type`
    )
    .all(...params);

  const sourceMap = new Map(sourceRows.map((r) => [r.sourceType, r]));
  const bySourceType = VALID_SOURCE_TYPES.map(
    (sourceType) =>
      sourceMap.get(sourceType) ?? {
        sourceType,
        encryptions: 0,
        decryptions: 0,
        total: 0,
      }
  );

  const byDate = db
    .prepare<
      unknown[],
      { date: string; encryptions: number; decryptions: number; total: number }
    >(
      `SELECT
        substr(created_at, 1, 10) AS date,
        COALESCE(SUM(CASE WHEN operation = 'encrypt' THEN 1 ELSE 0 END), 0) AS encryptions,
        COALESCE(SUM(CASE WHEN operation = 'decrypt' THEN 1 ELSE 0 END), 0) AS decryptions,
        COUNT(*) AS total
      FROM audit_logs ${whereSql}
      GROUP BY date
      ORDER BY date ASC`
    )
    .all(...params);

  const byUser = db
    .prepare<
      unknown[],
      { userId: string; userEmail: string; encryptions: number; decryptions: number; total: number }
    >(
      `SELECT
        user_id AS userId,
        user_email AS userEmail,
        COALESCE(SUM(CASE WHEN operation = 'encrypt' THEN 1 ELSE 0 END), 0) AS encryptions,
        COALESCE(SUM(CASE WHEN operation = 'decrypt' THEN 1 ELSE 0 END), 0) AS decryptions,
        COUNT(*) AS total
      FROM audit_logs ${whereSql}
      GROUP BY user_id, user_email
      ORDER BY total DESC, user_email ASC`
    )
    .all(...params);

  return {
    totals: totalsRow,
    bySourceType,
    byDate,
    byUser,
  };
}
