export interface ApiErrorPayload {
  error: {
    code: string;
    message: string;
    details?: unknown;
  };
}

export interface User {
  id: string;
  email: string;
  displayName: string;
  createdAt: string;
}

export interface AuthResponse {
  token: string;
  user: User;
}

export interface MeResponse {
  user: User;
}

export interface HealthResponse {
  status: string;
  timestamp: string;
}

export interface TextEncryptRequest {
  plainText: string;
  passphrase: string;
}

export interface TextEncryptResponse {
  encryptedText: string;
  algorithm: string;
  keyFingerprint: string;
  plainSizeBytes: number;
  encryptedSizeBytes: number;
}

export interface TextDecryptRequest {
  encryptedText: string;
  passphrase: string;
}

export interface TextDecryptResponse {
  plainText: string;
  algorithm: string;
  keyFingerprint: string;
  plainSizeBytes: number;
}

export type FileSourceType = 'file' | 'excel';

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

export interface FileListResponse {
  files: FileRecord[];
}

export interface FileUploadResponse {
  file: FileRecord;
}

export interface FileDeleteResponse {
  deleted: boolean;
  id: string;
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
  deliveryMode: 'local' | 'local+smtp';
  smtpStatus: 'skipped' | 'sent' | 'failed';
  smtpError: string | null;
  createdAt: string;
}

export interface MailListResponse {
  messages: MailRecord[];
}

export interface MailSendRequest {
  recipientEmail: string;
  subject: string;
  body: string;
  passphrase: string;
}

export interface MailSendResponse {
  message: MailRecord;
}

export interface MailDecryptResponse {
  id: string;
  subject: string;
  body: string;
  keyFingerprint: string;
}

export interface SmtpSettings {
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

export interface SmtpSettingsResponse {
  settings: SmtpSettings;
}

export interface SmtpSettingsUpdateRequest {
  host: string;
  port: number;
  secure: boolean;
  username: string;
  password?: string;
  fromEmail: string;
  enabled: boolean;
}

export interface RdbmsTableInfo {
  name: string;
  rowCount: number;
  columns: string[];
}

export interface RdbmsTablesResponse {
  tables: RdbmsTableInfo[];
}

export interface RdbmsPreviewResponse {
  tableName: string;
  columns: string[];
  rows: Array<Record<string, unknown>>;
  totalRows: number;
}

export interface RdbmsExportEncryptRequest {
  passphrase: string;
  filenamePrefix?: string;
}

export interface RdbmsExportsResponse {
  exports: FileRecord[];
}

export type AuditOperation = 'encrypt' | 'decrypt';
export type AuditSourceType = 'text' | 'file' | 'mail' | 'excel';
export type AuditStatus = 'success' | 'failed';
export type AuditScope = 'mine' | 'all';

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

export interface AuditPagination {
  page: number;
  pageSize: number;
  total: number;
  totalPages: number;
}

export interface AuditLogsResponse {
  logs: AuditLogRecord[];
  pagination: AuditPagination;
}

export interface AuditLogsQuery {
  operation?: AuditOperation | '';
  sourceType?: AuditSourceType | '';
  status?: AuditStatus | '';
  from?: string;
  to?: string;
  scope?: AuditScope;
  page?: number;
  pageSize?: number;
}

export interface ReportSummaryQuery {
  from?: string;
  to?: string;
  scope?: AuditScope;
}

export interface ReportSummaryResponse {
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
