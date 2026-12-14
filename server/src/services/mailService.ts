import crypto from 'crypto';
import nodemailer from 'nodemailer';
import { ALGORITHM, DecryptionError, decryptText, encryptText } from '../crypto/cipher';
import { AppError } from '../middleware/errorHandler';
import type {
  AuthUser,
  DbInstance,
  MailDeliveryMode,
  MailRecord,
  SmtpSettingsMasked,
  SmtpStatus,
} from '../types';
import { recordAudit } from './auditService';

export interface SmtpTransportLike {
  sendMail(mailOptions: {
    from: string;
    to: string;
    subject: string;
    text: string;
  }): Promise<unknown>;
}

export type SmtpTransportFactory = (options: {
  host: string;
  port: number;
  secure: boolean;
  auth?: { user: string; pass: string };
}) => SmtpTransportLike;

const defaultTransportFactory: SmtpTransportFactory = (options) =>
  nodemailer.createTransport(options);

interface MailRow {
  id: string;
  sender_id: string;
  sender_email: string;
  recipient_email: string;
  subject_label: string;
  encrypted_payload: string;
  algorithm: string;
  key_fingerprint: string;
  payload_size_bytes: number;
  delivery_mode: MailDeliveryMode;
  smtp_status: SmtpStatus;
  smtp_error: string | null;
  created_at: string;
}

interface SmtpSettingsRow {
  user_id: string;
  host: string;
  port: number;
  secure: number;
  username: string;
  encrypted_password: string;
  from_email: string;
  enabled: number;
  updated_at: string;
}

export interface SendMailInput {
  recipientEmail: string;
  subject: string;
  body: string;
  passphrase: string;
}

export interface UpsertSmtpSettingsInput {
  host: string;
  port: number;
  secure: boolean;
  username: string;
  password?: string;
  fromEmail: string;
  enabled: boolean;
}

const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
const MASKED_SUBJECT_LABEL = '[Encrypted Message]';

function mapMailRow(row: MailRow): MailRecord {
  return {
    id: row.id,
    senderId: row.sender_id,
    senderEmail: row.sender_email,
    recipientEmail: row.recipient_email,
    subjectLabel: row.subject_label,
    encryptedPayload: row.encrypted_payload,
    algorithm: row.algorithm,
    keyFingerprint: row.key_fingerprint,
    payloadSizeBytes: row.payload_size_bytes,
    deliveryMode: row.delivery_mode,
    smtpStatus: row.smtp_status,
    smtpError: row.smtp_error,
    createdAt: row.created_at,
  };
}

function mapSmtpSettingsRow(row: SmtpSettingsRow | undefined): SmtpSettingsMasked {
  if (!row) {
    return {
      configured: false,
      host: '',
      port: 587,
      secure: false,
      username: '',
      fromEmail: '',
      enabled: false,
      hasPassword: false,
      updatedAt: null,
    };
  }
  return {
    configured: true,
    host: row.host,
    port: row.port,
    secure: Boolean(row.secure),
    username: row.username,
    fromEmail: row.from_email,
    enabled: Boolean(row.enabled),
    hasPassword: Boolean(row.encrypted_password),
    updatedAt: row.updated_at,
  };
}

export function getInbox(db: DbInstance, userEmail: string): MailRecord[] {
  const rows = db
    .prepare<[string], MailRow>(
      'SELECT * FROM encrypted_mails WHERE LOWER(recipient_email) = LOWER(?) ORDER BY created_at DESC, rowid DESC'
    )
    .all(userEmail);
  return rows.map(mapMailRow);
}

export function getOutbox(db: DbInstance, userId: string): MailRecord[] {
  const rows = db
    .prepare<[string], MailRow>(
      'SELECT * FROM encrypted_mails WHERE sender_id = ? ORDER BY created_at DESC, rowid DESC'
    )
    .all(userId);
  return rows.map(mapMailRow);
}

export function getSmtpSettings(db: DbInstance, userId: string): SmtpSettingsMasked {
  const row = db
    .prepare<[string], SmtpSettingsRow>('SELECT * FROM smtp_settings WHERE user_id = ?')
    .get(userId);
  return mapSmtpSettingsRow(row);
}

export function upsertSmtpSettings(
  db: DbInstance,
  userId: string,
  smtpSecret: string,
  input: UpsertSmtpSettingsInput
): SmtpSettingsMasked {
  const host = typeof input.host === 'string' ? input.host.trim() : '';
  const port = Number(input.port);
  const secure = Boolean(input.secure);
  const username = typeof input.username === 'string' ? input.username.trim() : '';
  const fromEmail = typeof input.fromEmail === 'string' ? input.fromEmail.trim() : '';
  const enabled = Boolean(input.enabled);

  if (!Number.isInteger(port) || port < 1 || port > 65535) {
    throw new AppError(400, 'VALIDATION_ERROR', 'SMTP port must be an integer between 1 and 65535', {
      field: 'port',
    });
  }

  if (enabled && (!host || !fromEmail || !EMAIL_RE.test(fromEmail))) {
    throw new AppError(
      400,
      'VALIDATION_ERROR',
      'Enabled SMTP configuration requires valid host and fromEmail',
      { field: !host ? 'host' : 'fromEmail' }
    );
  }

  if (fromEmail && !EMAIL_RE.test(fromEmail)) {
    throw new AppError(400, 'VALIDATION_ERROR', 'fromEmail must be a valid email address', {
      field: 'fromEmail',
    });
  }

  const existing = db
    .prepare<[string], SmtpSettingsRow>('SELECT * FROM smtp_settings WHERE user_id = ?')
    .get(userId);

  let encryptedPassword = existing?.encrypted_password ?? '';
  if (typeof input.password === 'string' && input.password.length > 0) {
    encryptedPassword = encryptText(input.password, smtpSecret).encryptedText;
  }

  const updatedAt = new Date().toISOString();

  db.prepare(
    `INSERT INTO smtp_settings (
      user_id, host, port, secure, username, encrypted_password, from_email, enabled, updated_at
    ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)
    ON CONFLICT(user_id) DO UPDATE SET
      host = excluded.host,
      port = excluded.port,
      secure = excluded.secure,
      username = excluded.username,
      encrypted_password = excluded.encrypted_password,
      from_email = excluded.from_email,
      enabled = excluded.enabled,
      updated_at = excluded.updated_at`
  ).run(
    userId,
    host,
    port,
    secure ? 1 : 0,
    username,
    encryptedPassword,
    fromEmail,
    enabled ? 1 : 0,
    updatedAt
  );

  return getSmtpSettings(db, userId);
}

export async function sendEncryptedMail(
  db: DbInstance,
  sender: AuthUser,
  smtpSecret: string,
  input: SendMailInput,
  transportFactory: SmtpTransportFactory = defaultTransportFactory
): Promise<MailRecord> {
  const recipientEmail = typeof input.recipientEmail === 'string' ? input.recipientEmail.trim() : '';
  const subject = typeof input.subject === 'string' ? input.subject : '';
  const body = typeof input.body === 'string' ? input.body : '';
  const passphrase = typeof input.passphrase === 'string' ? input.passphrase : '';

  if (!recipientEmail || !EMAIL_RE.test(recipientEmail)) {
    throw new AppError(400, 'VALIDATION_ERROR', 'A valid recipientEmail is required', {
      field: 'recipientEmail',
    });
  }
  if (typeof input.subject !== 'string') {
    throw new AppError(400, 'VALIDATION_ERROR', 'Subject must be a string', {
      field: 'subject',
    });
  }
  if (!body) {
    throw new AppError(400, 'VALIDATION_ERROR', 'Email body must not be empty', {
      field: 'body',
    });
  }
  if (!passphrase) {
    throw new AppError(400, 'VALIDATION_ERROR', 'Encryption passphrase is required', {
      field: 'passphrase',
    });
  }

  // Mandatory encryption converter step BEFORE persisting or sending via SMTP.
  const serializedPayload = JSON.stringify({ subject, body });
  const encrypted = encryptText(serializedPayload, passphrase);
  const payloadSizeBytes = encrypted.encryptedSizeBytes;

  let deliveryMode: MailDeliveryMode = 'local';
  let smtpStatus: SmtpStatus = 'skipped';
  let smtpError: string | null = null;

  const smtpRow = db
    .prepare<[string], SmtpSettingsRow>('SELECT * FROM smtp_settings WHERE user_id = ?')
    .get(sender.id);

  if (smtpRow && smtpRow.enabled === 1) {
    deliveryMode = 'local+smtp';
    try {
      let smtpPassword = '';
      if (smtpRow.encrypted_password) {
        smtpPassword = decryptText(smtpRow.encrypted_password, smtpSecret).plainText;
      }

      const transporter = transportFactory({
        host: smtpRow.host,
        port: smtpRow.port,
        secure: Boolean(smtpRow.secure),
        ...(smtpRow.username
          ? { auth: { user: smtpRow.username, pass: smtpPassword } }
          : {}),
      });

      await transporter.sendMail({
        from: smtpRow.from_email,
        to: recipientEmail,
        subject: MASKED_SUBJECT_LABEL,
        text: encrypted.encryptedText,
      });

      smtpStatus = 'sent';
    } catch (err) {
      smtpStatus = 'failed';
      smtpError = err instanceof Error ? err.message : 'SMTP delivery failed';
    }
  }

  const id = crypto.randomUUID();
  db.prepare(
    `INSERT INTO encrypted_mails (
      id, sender_id, sender_email, recipient_email, subject_label,
      encrypted_payload, algorithm, key_fingerprint, payload_size_bytes,
      delivery_mode, smtp_status, smtp_error
    ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`
  ).run(
    id,
    sender.id,
    sender.email,
    recipientEmail,
    MASKED_SUBJECT_LABEL,
    encrypted.encryptedText,
    ALGORITHM,
    encrypted.keyFingerprint,
    payloadSizeBytes,
    deliveryMode,
    smtpStatus,
    smtpError
  );

  recordAudit(db, {
    userId: sender.id,
    userEmail: sender.email,
    operation: 'encrypt',
    sourceType: 'mail',
    artifactName: `mail-to-${recipientEmail}`,
    sizeBytes: payloadSizeBytes,
    algorithm: ALGORITHM,
    keyFingerprint: encrypted.keyFingerprint,
    status: 'success',
  });

  const inserted = db
    .prepare<[string], MailRow>('SELECT * FROM encrypted_mails WHERE id = ?')
    .get(id)!;
  return mapMailRow(inserted);
}

export function decryptMailById(
  db: DbInstance,
  user: AuthUser,
  mailId: string,
  passphrase: string
): { id: string; subject: string; body: string; keyFingerprint: string } {
  if (!passphrase) {
    throw new AppError(400, 'VALIDATION_ERROR', 'Passphrase is required', {
      field: 'passphrase',
    });
  }

  const row = db
    .prepare<[string], MailRow>('SELECT * FROM encrypted_mails WHERE id = ?')
    .get(mailId);

  if (!row) {
    throw new AppError(404, 'NOT_FOUND', 'Encrypted mail message not found');
  }

  const isAuthorized =
    row.sender_id === user.id ||
    row.recipient_email.toLowerCase() === user.email.toLowerCase();

  if (!isAuthorized) {
    throw new AppError(403, 'FORBIDDEN', 'You do not have access to this encrypted message');
  }

  try {
    const decrypted = decryptText(row.encrypted_payload, passphrase);
    const parsed = JSON.parse(decrypted.plainText) as { subject?: unknown; body?: unknown };

    if (typeof parsed.subject !== 'string' || typeof parsed.body !== 'string') {
      throw new DecryptionError('Decrypted mail payload has unexpected structure');
    }

    recordAudit(db, {
      userId: user.id,
      userEmail: user.email,
      operation: 'decrypt',
      sourceType: 'mail',
      artifactName: `mail-${row.id}`,
      sizeBytes: decrypted.plainSizeBytes,
      algorithm: ALGORITHM,
      keyFingerprint: decrypted.keyFingerprint,
      status: 'success',
    });

    return {
      id: row.id,
      subject: parsed.subject,
      body: parsed.body,
      keyFingerprint: decrypted.keyFingerprint,
    };
  } catch (err) {
    const errorMessage =
      err instanceof Error ? err.message : 'Invalid passphrase or corrupted ciphertext';

    recordAudit(db, {
      userId: user.id,
      userEmail: user.email,
      operation: 'decrypt',
      sourceType: 'mail',
      artifactName: `mail-${row.id}`,
      sizeBytes: row.payload_size_bytes,
      algorithm: ALGORITHM,
      keyFingerprint: null,
      status: 'failed',
      errorMessage,
    });

    throw new AppError(400, 'DECRYPTION_FAILED', 'Invalid passphrase or corrupted ciphertext');
  }
}
