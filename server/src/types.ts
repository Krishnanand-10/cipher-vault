import type Database from 'better-sqlite3';

export type AuditOperation = 'encrypt' | 'decrypt';
export type AuditSourceType = 'text' | 'file' | 'mail' | 'excel';
export type AuditStatus = 'success' | 'failed';
export type FileSourceType = 'file' | 'excel';
export type MailDeliveryMode = 'local' | 'local+smtp';
export type SmtpStatus = 'skipped' | 'sent' | 'failed';

export interface AuthUser {
  id: string;
  email: string;
  displayName: string;
}

export interface UserRecord extends AuthUser {
  createdAt: string;
}

export interface FileRecord {
  id: string;
  originalFilename: string;
  mimeType: string;
  originalSizeBytes: number;
  encryptedSizeBytes: number;
  algorithm: string;
  keyFingerprint: string;
  sourceType: FileSourceType;
  sourceTable: string | null;
  createdAt: string;
}

export interface MailRecord {
  id: string;
  senderId: string;
  senderEmail: string;
  recipientEmail: string;
  subjectLabel: string;
  encryptedPayload: string;
  algorithm: string;
  keyFingerprint: string;
  payloadSizeBytes: number;
  deliveryMode: MailDeliveryMode;
  smtpStatus: SmtpStatus;
  smtpError: string | null;
  createdAt: string;
}

export interface SmtpSettingsMasked {
  configured: boolean;
  host: string;
  port: number;
  secure: boolean;
  username: string;
  fromEmail: string;
  enabled: boolean;
  hasPassword: boolean;
  updatedAt: string | null;
}

export interface AuditLogRecord {
  id: string;
  userId: string;
  userEmail: string;
  operation: AuditOperation;
  sourceType: AuditSourceType;
  artifactName: string;
  sizeBytes: number;
  algorithm: string;
  keyFingerprint: string | null;
  status: AuditStatus;
  errorMessage: string | null;
  createdAt: string;
}

export interface PaginationMeta {
  page: number;
  pageSize: number;
  total: number;
  totalPages: number;
}

export interface SummaryReport {
  totals: {
    totalOperations: number;
    encryptions: number;
    decryptions: number;
    succeeded: number;
    failed: number;
    totalBytesProcessed: number;
  };
  bySourceType: Array<{
    sourceType: AuditSourceType;
    encryptions: number;
    decryptions: number;
    total: number;
  }>;
  byDate: Array<{
    date: string;
    encryptions: number;
    decryptions: number;
    total: number;
  }>;
  byUser: Array<{
    userId: string;
    userEmail: string;
    encryptions: number;
    decryptions: number;
    total: number;
  }>;
}

export interface RdbmsTableInfo {
  name: string;
  rowCount: number;
  columns: string[];
}

export interface ApiErrorPayload {
  error: {
    code: string;
    message: string;
    details?: unknown;
  };
}

export type DbInstance = Database.Database;
