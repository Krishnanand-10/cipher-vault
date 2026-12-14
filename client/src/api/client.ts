import type {
  ApiErrorPayload,
  AuditLogsQuery,
  AuditLogsResponse,
  AuthResponse,
  FileDeleteResponse,
  FileListResponse,
  FileSourceType,
  FileUploadResponse,
  HealthResponse,
  MailDecryptResponse,
  MailListResponse,
  MailSendRequest,
  MailSendResponse,
  MeResponse,
  RdbmsExportEncryptRequest,
  RdbmsExportsResponse,
  RdbmsPreviewResponse,
  RdbmsTablesResponse,
  ReportSummaryQuery,
  ReportSummaryResponse,
  SmtpSettingsResponse,
  SmtpSettingsUpdateRequest,
  TextDecryptRequest,
  TextDecryptResponse,
  TextEncryptRequest,
  TextEncryptResponse,
} from '../types/api';

const TOKEN_STORAGE_KEY = 'cipher_vault_token';

export class ApiError extends Error {
  readonly status: number;
  readonly code: string;
  readonly details?: unknown;

  constructor(status: number, code: string, message: string, details?: unknown) {
    super(message);
    this.name = 'ApiError';
    this.status = status;
    this.code = code;
    this.details = details;
  }
}

export function getStoredToken(): string | null {
  try {
    return localStorage.getItem(TOKEN_STORAGE_KEY);
  } catch {
    return null;
  }
}

export function setStoredToken(token: string | null): void {
  try {
    if (token) {
      localStorage.setItem(TOKEN_STORAGE_KEY, token);
    } else {
      localStorage.removeItem(TOKEN_STORAGE_KEY);
    }
  } catch {
    // Ignore storage errors in restricted environments
  }
}

type UnauthorizedHandler = () => void;
let onUnauthorized: UnauthorizedHandler | null = null;

export function registerUnauthorizedHandler(handler: UnauthorizedHandler | null): void {
  onUnauthorized = handler;
}

async function parseErrorResponse(res: Response): Promise<ApiError> {
  let code = 'HTTP_ERROR';
  let message = `Request failed with status ${res.status}`;
  let details: unknown;

  try {
    const contentType = res.headers.get('content-type') || '';
    if (contentType.includes('application/json')) {
      const payload = (await res.json()) as Partial<ApiErrorPayload>;
      if (payload?.error) {
        code = payload.error.code || code;
        message = payload.error.message || message;
        details = payload.error.details;
      }
    } else {
      const text = await res.text();
      if (text.trim()) {
        message = text.trim();
      }
    }
  } catch {
    // Fall back to default message
  }

  if (res.status === 401 && onUnauthorized) {
    onUnauthorized();
  }

  return new ApiError(res.status, code, message, details);
}

function buildHeaders(extra?: HeadersInit, isFormData = false): Headers {
  const headers = new Headers(extra);
  const token = getStoredToken();
  if (token) {
    headers.set('Authorization', `Bearer ${token}`);
  }
  if (!isFormData && !headers.has('Content-Type')) {
    headers.set('Content-Type', 'application/json');
  }
  return headers;
}

async function requestJson<T>(path: string, init: RequestInit = {}): Promise<T> {
  const isFormData = typeof FormData !== 'undefined' && init.body instanceof FormData;
  const res = await fetch(path, {
    ...init,
    headers: buildHeaders(init.headers, isFormData),
  });

  if (!res.ok) {
    throw await parseErrorResponse(res);
  }

  return (await res.json()) as T;
}

export interface DownloadedBlob {
  blob: Blob;
  filename: string;
  contentType: string;
}

export function extractFilenameFromHeaders(headers: Headers, fallback: string): string {
  const originalHeader = headers.get('X-Original-Filename');
  if (originalHeader && originalHeader.trim()) {
    return originalHeader.trim();
  }

  const disposition = headers.get('Content-Disposition');
  if (disposition) {
    // Match RFC 5987 filename*=UTF-8''... first, then quoted/unquoted filename=
    const utf8Match = /filename\*=UTF-8''([^;]+)/i.exec(disposition);
    if (utf8Match?.[1]) {
      try {
        return decodeURIComponent(utf8Match[1].trim());
      } catch {
        return utf8Match[1].trim();
      }
    }
    const basicMatch = /filename="([^"]+)"|filename=([^;]+)/i.exec(disposition);
    const matched = basicMatch?.[1] || basicMatch?.[2];
    if (matched && matched.trim()) {
      return matched.trim().replace(/^"|"$/g, '');
    }
  }

  return fallback;
}

async function requestBlob(
  path: string,
  init: RequestInit = {},
  fallbackFilename = 'download.bin'
): Promise<DownloadedBlob> {
  const isFormData = typeof FormData !== 'undefined' && init.body instanceof FormData;
  const headers = buildHeaders(init.headers, isFormData);
  if (!init.body && !isFormData) {
    headers.delete('Content-Type');
  }

  const res = await fetch(path, {
    ...init,
    headers,
  });

  if (!res.ok) {
    throw await parseErrorResponse(res);
  }

  const blob = await res.blob();
  const filename = extractFilenameFromHeaders(res.headers, fallbackFilename);
  const contentType = res.headers.get('Content-Type') || 'application/octet-stream';
  return { blob, filename, contentType };
}

export function triggerBrowserDownload(blob: Blob, filename: string): void {
  const url = URL.createObjectURL(blob);
  const anchor = document.createElement('a');
  anchor.href = url;
  anchor.download = filename;
  anchor.style.display = 'none';
  document.body.appendChild(anchor);
  anchor.click();
  document.body.removeChild(anchor);
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}

function buildQuery(params: Record<string, string | number | undefined>): string {
  const search = new URLSearchParams();
  for (const [key, value] of Object.entries(params)) {
    if (value !== undefined && value !== '') {
      search.set(key, String(value));
    }
  }
  const qs = search.toString();
  return qs ? `?${qs}` : '';
}

export const apiClient = {
  // Health
  health(): Promise<HealthResponse> {
    return requestJson<HealthResponse>('/api/health');
  },

  // Auth
  register(payload: { email: string; displayName: string; password: string }): Promise<AuthResponse> {
    return requestJson<AuthResponse>('/api/auth/register', {
      method: 'POST',
      body: JSON.stringify(payload),
    });
  },

  login(payload: { email: string; password: string }): Promise<AuthResponse> {
    return requestJson<AuthResponse>('/api/auth/login', {
      method: 'POST',
      body: JSON.stringify(payload),
    });
  },

  me(): Promise<MeResponse> {
    return requestJson<MeResponse>('/api/auth/me');
  },

  // Text Cryptography
  encryptText(payload: TextEncryptRequest): Promise<TextEncryptResponse> {
    return requestJson<TextEncryptResponse>('/api/crypto/text/encrypt', {
      method: 'POST',
      body: JSON.stringify(payload),
    });
  },

  decryptText(payload: TextDecryptRequest): Promise<TextDecryptResponse> {
    return requestJson<TextDecryptResponse>('/api/crypto/text/decrypt', {
      method: 'POST',
      body: JSON.stringify(payload),
    });
  },

  // File Vault
  listFiles(sourceType: FileSourceType | 'all' = 'file'): Promise<FileListResponse> {
    return requestJson<FileListResponse>(`/api/files${buildQuery({ sourceType })}`);
  },

  encryptFile(file: File, passphrase: string): Promise<FileUploadResponse> {
    const form = new FormData();
    form.append('file', file);
    form.append('passphrase', passphrase);
    return requestJson<FileUploadResponse>('/api/files/encrypt', {
      method: 'POST',
      body: form,
    });
  },

  downloadEncryptedFile(id: string, fallbackFilename: string): Promise<DownloadedBlob> {
    return requestBlob(`/api/files/${encodeURIComponent(id)}/encrypted`, { method: 'GET' }, fallbackFilename);
  },

  decryptStoredFile(id: string, passphrase: string, fallbackFilename: string): Promise<DownloadedBlob> {
    return requestBlob(
      `/api/files/${encodeURIComponent(id)}/decrypt`,
      {
        method: 'POST',
        body: JSON.stringify({ passphrase }),
      },
      fallbackFilename
    );
  },

  decryptUploadedFile(file: File, passphrase: string): Promise<DownloadedBlob> {
    const form = new FormData();
    form.append('file', file);
    form.append('passphrase', passphrase);
    const stripped = file.name.endsWith('.enc') ? file.name.slice(0, -4) : `decrypted_${file.name}`;
    return requestBlob(
      '/api/files/decrypt-upload',
      {
        method: 'POST',
        body: form,
      },
      stripped || 'decrypted-file'
    );
  },

  deleteFile(id: string): Promise<FileDeleteResponse> {
    return requestJson<FileDeleteResponse>(`/api/files/${encodeURIComponent(id)}`, {
      method: 'DELETE',
    });
  },

  // Encrypted Mail
  getInbox(): Promise<MailListResponse> {
    return requestJson<MailListResponse>('/api/mail/inbox');
  },

  getOutbox(): Promise<MailListResponse> {
    return requestJson<MailListResponse>('/api/mail/outbox');
  },

  sendMail(payload: MailSendRequest): Promise<MailSendResponse> {
    return requestJson<MailSendResponse>('/api/mail/send', {
      method: 'POST',
      body: JSON.stringify(payload),
    });
  },

  decryptMail(id: string, passphrase: string): Promise<MailDecryptResponse> {
    return requestJson<MailDecryptResponse>(`/api/mail/${encodeURIComponent(id)}/decrypt`, {
      method: 'POST',
      body: JSON.stringify({ passphrase }),
    });
  },

  getSmtpSettings(): Promise<SmtpSettingsResponse> {
    return requestJson<SmtpSettingsResponse>('/api/mail/smtp-settings');
  },

  updateSmtpSettings(payload: SmtpSettingsUpdateRequest): Promise<SmtpSettingsResponse> {
    return requestJson<SmtpSettingsResponse>('/api/mail/smtp-settings', {
      method: 'PUT',
      body: JSON.stringify(payload),
    });
  },

  // RDBMS to Excel
  listRdbmsTables(): Promise<RdbmsTablesResponse> {
    return requestJson<RdbmsTablesResponse>('/api/rdbms/tables');
  },

  previewRdbmsTable(tableName: string, limit = 50): Promise<RdbmsPreviewResponse> {
    return requestJson<RdbmsPreviewResponse>(
      `/api/rdbms/tables/${encodeURIComponent(tableName)}/preview${buildQuery({ limit })}`
    );
  },

  exportAndEncryptTable(tableName: string, payload: RdbmsExportEncryptRequest): Promise<FileUploadResponse> {
    return requestJson<FileUploadResponse>(
      `/api/rdbms/tables/${encodeURIComponent(tableName)}/export-encrypt`,
      {
        method: 'POST',
        body: JSON.stringify(payload),
      }
    );
  },

  listRdbmsExports(): Promise<RdbmsExportsResponse> {
    return requestJson<RdbmsExportsResponse>('/api/rdbms/exports');
  },

  decryptStoredExcelExport(id: string, passphrase: string, fallbackFilename: string): Promise<DownloadedBlob> {
    return requestBlob(
      `/api/rdbms/exports/${encodeURIComponent(id)}/decrypt`,
      {
        method: 'POST',
        body: JSON.stringify({ passphrase }),
      },
      fallbackFilename
    );
  },

  decryptUploadedExcel(file: File, passphrase: string): Promise<DownloadedBlob> {
    const form = new FormData();
    form.append('file', file);
    form.append('passphrase', passphrase);
    const stripped = file.name.endsWith('.enc') ? file.name.slice(0, -4) : `${file.name}.xlsx`;
    return requestBlob(
      '/api/rdbms/decrypt-upload',
      {
        method: 'POST',
        body: form,
      },
      stripped || 'restored.xlsx'
    );
  },

  // Audit & Reports
  getAuditLogs(query: AuditLogsQuery = {}): Promise<AuditLogsResponse> {
    return requestJson<AuditLogsResponse>(
      `/api/audit/logs${buildQuery({
        operation: query.operation,
        sourceType: query.sourceType,
        status: query.status,
        from: query.from,
        to: query.to,
        scope: query.scope,
        page: query.page,
        pageSize: query.pageSize,
      })}`
    );
  },

  getReportSummary(query: ReportSummaryQuery = {}): Promise<ReportSummaryResponse> {
    return requestJson<ReportSummaryResponse>(
      `/api/reports/summary${buildQuery({
        from: query.from,
        to: query.to,
        scope: query.scope,
      })}`
    );
  },
};
