import fs from 'fs';
import os from 'os';
import path from 'path';
import ExcelJS from 'exceljs';
import request from 'supertest';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { createApp } from '../src/app';
import type { AppConfig } from '../src/config';
import { createDatabase } from '../src/db/connection';
import { applySchema } from '../src/db/schema';
import { seedSampleTables } from '../src/db/seed';
import type { SmtpTransportFactory } from '../src/services/mailService';
import type { DbInstance } from '../src/types';

function binaryParser(res: request.Response, callback: (err: Error | null, body: Buffer) => void) {
  const chunks: Buffer[] = [];
  res.on('data', (chunk: Buffer) => chunks.push(chunk));
  res.on('end', () => callback(null, Buffer.concat(chunks)));
}

describe('Cipher Vault REST API integration', () => {
  let tmpDir: string;
  let db: DbInstance;
  let config: AppConfig;
  let sentSmtpPayloads: Array<{ from: string; to: string; subject: string; text: string }>;
  let shouldFailSmtp = false;

  const mockTransportFactory: SmtpTransportFactory = () => ({
    async sendMail(mailOptions) {
      if (shouldFailSmtp) {
        throw new Error('Simulated SMTP connection refused');
      }
      sentSmtpPayloads.push(mailOptions);
      return { messageId: 'mock-id' };
    },
  });

  function makeApp() {
    return createApp({ db, config, transportFactory: mockTransportFactory });
  }

  beforeEach(() => {
    tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), 'cv-api-test-'));
    const storageDir = path.join(tmpDir, 'storage');
    fs.mkdirSync(storageDir, { recursive: true });

    db = createDatabase(path.join(tmpDir, 'cipher-vault.db'));
    applySchema(db);
    seedSampleTables(db);

    config = {
      port: 3001,
      jwtSecret: 'test-jwt-secret',
      jwtSecretIsDefault: false,
      smtpSecret: 'test-smtp-secret',
      dbPath: path.join(tmpDir, 'cipher-vault.db'),
      storageDir,
      clientOrigin: 'http://localhost:5173',
      maxFileSizeBytes: 25 * 1024 * 1024,
    };

    sentSmtpPayloads = [];
    shouldFailSmtp = false;
  });

  afterEach(() => {
    db.close();
    fs.rmSync(tmpDir, { recursive: true, force: true });
  });

  async function registerUser(
    app: ReturnType<typeof makeApp>,
    email: string,
    displayName: string,
    password = 'Password123!'
  ) {
    const res = await request(app)
      .post('/api/auth/register')
      .send({ email, displayName, password });
    expect(res.status).toBe(201);
    return res.body as { token: string; user: { id: string; email: string; displayName: string } };
  }

  it('serves health check publicly and enforces auth on protected routes', async () => {
    const app = makeApp();

    const health = await request(app).get('/api/health');
    expect(health.status).toBe(200);
    expect(health.body.status).toBe('ok');

    const meUnauth = await request(app).get('/api/auth/me');
    expect(meUnauth.status).toBe(401);
    expect(meUnauth.body.error.code).toBe('UNAUTHORIZED');

    const textUnauth = await request(app)
      .post('/api/crypto/text/encrypt')
      .send({ plainText: 'hi', passphrase: 'secret' });
    expect(textUnauth.status).toBe(401);
  });

  it('handles user registration, duplicate email 409, login, and /api/auth/me', async () => {
    const app = makeApp();

    const badReg = await request(app)
      .post('/api/auth/register')
      .send({ email: 'alice@example.com', displayName: 'Alice', password: 'short' });
    expect(badReg.status).toBe(400);
    expect(badReg.body.error.code).toBe('VALIDATION_ERROR');

    const reg = await registerUser(app, 'Alice@example.com', 'Alice');
    expect(reg.user.email).toBe('alice@example.com');
    expect((reg.user as Record<string, unknown>).passwordHash).toBeUndefined();

    const dup = await request(app)
      .post('/api/auth/register')
      .send({ email: 'alice@example.com', displayName: 'Alice 2', password: 'Password123!' });
    expect(dup.status).toBe(409);
    expect(dup.body.error.code).toBe('EMAIL_EXISTS');

    const badLogin = await request(app)
      .post('/api/auth/login')
      .send({ email: 'alice@example.com', password: 'WrongPassword!' });
    expect(badLogin.status).toBe(401);
    expect(badLogin.body.error.code).toBe('INVALID_CREDENTIALS');

    const login = await request(app)
      .post('/api/auth/login')
      .send({ email: 'alice@example.com', password: 'Password123!' });
    expect(login.status).toBe(200);
    expect(login.body.token).toBeTruthy();

    const me = await request(app)
      .get('/api/auth/me')
      .set('Authorization', `Bearer ${login.body.token}`);
    expect(me.status).toBe(200);
    expect(me.body.user.email).toBe('alice@example.com');
    expect(me.body.user.displayName).toBe('Alice');
  });

  it('supports plain text encryption, decryption, failure handling, and audit logging', async () => {
    const app = makeApp();
    const { token } = await registerUser(app, 'alice@example.com', 'Alice');

    const invalid = await request(app)
      .post('/api/crypto/text/encrypt')
      .set('Authorization', `Bearer ${token}`)
      .send({ plainText: '', passphrase: 'secret' });
    expect(invalid.status).toBe(400);
    expect(invalid.body.error.code).toBe('VALIDATION_ERROR');

    const encRes = await request(app)
      .post('/api/crypto/text/encrypt')
      .set('Authorization', `Bearer ${token}`)
      .send({ plainText: 'Top secret note', passphrase: 'vault-key-99' });
    expect(encRes.status).toBe(200);
    expect(encRes.body.encryptedText).toMatch(/^CV1\./);
    expect(encRes.body.algorithm).toBe('AES-256-GCM');
    expect(encRes.body.keyFingerprint).toMatch(/^[0-9a-f]{16}$/);

    const decRes = await request(app)
      .post('/api/crypto/text/decrypt')
      .set('Authorization', `Bearer ${token}`)
      .send({ encryptedText: encRes.body.encryptedText, passphrase: 'vault-key-99' });
    expect(decRes.status).toBe(200);
    expect(decRes.body.plainText).toBe('Top secret note');

    const failRes = await request(app)
      .post('/api/crypto/text/decrypt')
      .set('Authorization', `Bearer ${token}`)
      .send({ encryptedText: encRes.body.encryptedText, passphrase: 'wrong-key' });
    expect(failRes.status).toBe(400);
    expect(failRes.body.error.code).toBe('DECRYPTION_FAILED');

    const logs = await request(app)
      .get('/api/audit/logs?sourceType=text')
      .set('Authorization', `Bearer ${token}`);
    expect(logs.status).toBe(200);
    expect(logs.body.logs).toHaveLength(3);
    expect(logs.body.logs[0].status).toBe('failed');
    expect(logs.body.logs[1].operation).toBe('decrypt');
    expect(logs.body.logs[2].operation).toBe('encrypt');
  });

  it('supports file upload encryption, vault listing, encrypted download, stored/upload decryption, and delete', async () => {
    const app = makeApp();
    const alice = await registerUser(app, 'alice@example.com', 'Alice');
    const bob = await registerUser(app, 'bob@example.com', 'Bob');

    const payloadBytes = Buffer.from('Sample PDF or binary content \x00\x01\x02\x03', 'binary');

    const missingPass = await request(app)
      .post('/api/files/encrypt')
      .set('Authorization', `Bearer ${alice.token}`)
      .attach('file', payloadBytes, { filename: 'secret.txt', contentType: 'text/plain' });
    expect(missingPass.status).toBe(400);

    const uploadRes = await request(app)
      .post('/api/files/encrypt')
      .set('Authorization', `Bearer ${alice.token}`)
      .field('passphrase', 'file-pass-123')
      .attach('file', payloadBytes, { filename: 'secret.txt', contentType: 'text/plain' });
    expect(uploadRes.status).toBe(201);
    const fileId = uploadRes.body.file.id as string;
    expect(uploadRes.body.file.originalFilename).toBe('secret.txt');
    expect(uploadRes.body.file.sourceType).toBe('file');

    const listAlice = await request(app)
      .get('/api/files')
      .set('Authorization', `Bearer ${alice.token}`);
    expect(listAlice.status).toBe(200);
    expect(listAlice.body.files).toHaveLength(1);

    const listBob = await request(app)
      .get('/api/files')
      .set('Authorization', `Bearer ${bob.token}`);
    expect(listBob.status).toBe(200);
    expect(listBob.body.files).toHaveLength(0);

    const bobDownload = await request(app)
      .get(`/api/files/${fileId}/encrypted`)
      .set('Authorization', `Bearer ${bob.token}`);
    expect(bobDownload.status).toBe(403);

    const encDownload = await request(app)
      .get(`/api/files/${fileId}/encrypted`)
      .set('Authorization', `Bearer ${alice.token}`)
      .buffer(true)
      .parse(binaryParser);
    expect(encDownload.status).toBe(200);
    const encBuf = encDownload.body as Buffer;
    expect(encBuf.subarray(0, 4).toString('ascii')).toBe('CVF1');
    expect(encDownload.headers['content-disposition']).toContain('secret.txt.enc');

    const badDecrypt = await request(app)
      .post(`/api/files/${fileId}/decrypt`)
      .set('Authorization', `Bearer ${alice.token}`)
      .send({ passphrase: 'bad' });
    expect(badDecrypt.status).toBe(400);
    expect(badDecrypt.body.error.code).toBe('DECRYPTION_FAILED');

    const storedDecrypt = await request(app)
      .post(`/api/files/${fileId}/decrypt`)
      .set('Authorization', `Bearer ${alice.token}`)
      .send({ passphrase: 'file-pass-123' })
      .buffer(true)
      .parse(binaryParser);
    expect(storedDecrypt.status).toBe(200);
    expect((storedDecrypt.body as Buffer).equals(payloadBytes)).toBe(true);
    expect(storedDecrypt.headers['x-original-filename']).toBe('secret.txt');

    const uploadDecrypt = await request(app)
      .post('/api/files/decrypt-upload')
      .set('Authorization', `Bearer ${alice.token}`)
      .field('passphrase', 'file-pass-123')
      .attach('file', encBuf, { filename: 'secret.txt.enc' })
      .buffer(true)
      .parse(binaryParser);
    expect(uploadDecrypt.status).toBe(200);
    expect((uploadDecrypt.body as Buffer).equals(payloadBytes)).toBe(true);
    expect(uploadDecrypt.headers['x-original-filename']).toBe('secret.txt');

    const delRes = await request(app)
      .delete(`/api/files/${fileId}`)
      .set('Authorization', `Bearer ${alice.token}`);
    expect(delRes.status).toBe(200);
    expect(delRes.body.deleted).toBe(true);

    const afterDelete = await request(app)
      .get(`/api/files/${fileId}/encrypted`)
      .set('Authorization', `Bearer ${alice.token}`);
    expect(afterDelete.status).toBe(404);
  });

  it('encrypts outbound mail before persistence, serves Inbox/Outbox, decrypts for recipient, and handles optional SMTP', async () => {
    const app = makeApp();
    const alice = await registerUser(app, 'alice@example.com', 'Alice');
    const bob = await registerUser(app, 'bob@example.com', 'Bob');
    const carol = await registerUser(app, 'carol@example.com', 'Carol');

    // Missing passphrase rejected
    const blocked = await request(app)
      .post('/api/mail/send')
      .set('Authorization', `Bearer ${alice.token}`)
      .send({ recipientEmail: 'bob@example.com', subject: 'Hi', body: 'Hello', passphrase: '' });
    expect(blocked.status).toBe(400);

    // Send locally without SMTP
    const sentLocal = await request(app)
      .post('/api/mail/send')
      .set('Authorization', `Bearer ${alice.token}`)
      .send({
        recipientEmail: 'bob@example.com',
        subject: 'Q4 Launch Codes',
        body: 'Launch sequence alpha-77',
        passphrase: 'mail-secret-pass',
      });
    expect(sentLocal.status).toBe(201);
    const mail = sentLocal.body.message;
    expect(mail.subjectLabel).toBe('[Encrypted Message]');
    expect(mail.encryptedPayload).toMatch(/^CV1\./);
    expect(mail.encryptedPayload).not.toContain('Launch sequence');
    expect(mail.deliveryMode).toBe('local');
    expect(mail.smtpStatus).toBe('skipped');

    const aliceOutbox = await request(app)
      .get('/api/mail/outbox')
      .set('Authorization', `Bearer ${alice.token}`);
    expect(aliceOutbox.status).toBe(200);
    expect(aliceOutbox.body.messages).toHaveLength(1);

    const bobInbox = await request(app)
      .get('/api/mail/inbox')
      .set('Authorization', `Bearer ${bob.token}`);
    expect(bobInbox.status).toBe(200);
    expect(bobInbox.body.messages).toHaveLength(1);

    const carolDecrypt = await request(app)
      .post(`/api/mail/${mail.id}/decrypt`)
      .set('Authorization', `Bearer ${carol.token}`)
      .send({ passphrase: 'mail-secret-pass' });
    expect(carolDecrypt.status).toBe(403);

    const bobWrongPass = await request(app)
      .post(`/api/mail/${mail.id}/decrypt`)
      .set('Authorization', `Bearer ${bob.token}`)
      .send({ passphrase: 'wrong' });
    expect(bobWrongPass.status).toBe(400);

    const bobDecrypt = await request(app)
      .post(`/api/mail/${mail.id}/decrypt`)
      .set('Authorization', `Bearer ${bob.token}`)
      .send({ passphrase: 'mail-secret-pass' });
    expect(bobDecrypt.status).toBe(200);
    expect(bobDecrypt.body.subject).toBe('Q4 Launch Codes');
    expect(bobDecrypt.body.body).toBe('Launch sequence alpha-77');

    // SMTP settings unconfigured -> masked configured
    const initialSmtp = await request(app)
      .get('/api/mail/smtp-settings')
      .set('Authorization', `Bearer ${alice.token}`);
    expect(initialSmtp.status).toBe(200);
    expect(initialSmtp.body.settings.configured).toBe(false);
    expect(initialSmtp.body.settings.hasPassword).toBe(false);

    const updatedSmtp = await request(app)
      .put('/api/mail/smtp-settings')
      .set('Authorization', `Bearer ${alice.token}`)
      .send({
        host: 'smtp.example.local',
        port: 587,
        secure: false,
        username: 'alice@example.com',
        password: 'smtp-app-password',
        fromEmail: 'alice@example.com',
        enabled: true,
      });
    expect(updatedSmtp.status).toBe(200);
    expect(updatedSmtp.body.settings.configured).toBe(true);
    expect(updatedSmtp.body.settings.hasPassword).toBe(true);
    expect(updatedSmtp.body.settings.password).toBeUndefined();

    // Send with SMTP enabled -> sends encrypted CV1 payload only
    const sentSmtp = await request(app)
      .post('/api/mail/send')
      .set('Authorization', `Bearer ${alice.token}`)
      .send({
        recipientEmail: 'bob@example.com',
        subject: 'External Secret',
        body: 'Encrypted body only',
        passphrase: 'smtp-mail-pass',
      });
    expect(sentSmtp.status).toBe(201);
    expect(sentSmtp.body.message.deliveryMode).toBe('local+smtp');
    expect(sentSmtp.body.message.smtpStatus).toBe('sent');
    expect(sentSmtpPayloads).toHaveLength(1);
    expect(sentSmtpPayloads[0].subject).toBe('[Encrypted Message]');
    expect(sentSmtpPayloads[0].text).toMatch(/^CV1\./);
    expect(sentSmtpPayloads[0].text).not.toContain('Encrypted body only');

    // SMTP failure preserves local record with smtpStatus: 'failed'
    shouldFailSmtp = true;
    const failedSmtp = await request(app)
      .post('/api/mail/send')
      .set('Authorization', `Bearer ${alice.token}`)
      .send({
        recipientEmail: 'bob@example.com',
        subject: 'Fallback Test',
        body: 'Still saved locally',
        passphrase: 'smtp-mail-pass',
      });
    expect(failedSmtp.status).toBe(201);
    expect(failedSmtp.body.message.deliveryMode).toBe('local+smtp');
    expect(failedSmtp.body.message.smtpStatus).toBe('failed');
    expect(failedSmtp.body.message.smtpError).toContain('Simulated SMTP');
  });

  it('exports RDBMS tables to encrypted .xlsx and decrypts back to valid Excel workbooks', async () => {
    const app = makeApp();
    const { token } = await registerUser(app, 'alice@example.com', 'Alice');

    const tablesRes = await request(app)
      .get('/api/rdbms/tables')
      .set('Authorization', `Bearer ${token}`);
    expect(tablesRes.status).toBe(200);
    expect(tablesRes.body.tables.map((t: { name: string }) => t.name)).toEqual([
      'employees',
      'financial_transactions',
      'inventory_items',
    ]);

    const previewRes = await request(app)
      .get('/api/rdbms/tables/employees/preview?limit=3')
      .set('Authorization', `Bearer ${token}`);
    expect(previewRes.status).toBe(200);
    expect(previewRes.body.rows).toHaveLength(3);
    expect(previewRes.body.totalRows).toBe(8);

    const restrictedRes = await request(app)
      .get('/api/rdbms/tables/users/preview')
      .set('Authorization', `Bearer ${token}`);
    expect(restrictedRes.status).toBe(403);

    const unknownRes = await request(app)
      .get('/api/rdbms/tables/does_not_exist/preview')
      .set('Authorization', `Bearer ${token}`);
    expect(unknownRes.status).toBe(404);

    const exportRes = await request(app)
      .post('/api/rdbms/tables/employees/export-encrypt')
      .set('Authorization', `Bearer ${token}`)
      .send({ passphrase: 'excel-vault-pass', filenamePrefix: 'staff' });
    expect(exportRes.status).toBe(201);
    const exportId = exportRes.body.file.id as string;
    expect(exportRes.body.file.sourceType).toBe('excel');
    expect(exportRes.body.file.sourceTable).toBe('employees');
    expect(exportRes.body.file.originalFilename).toMatch(/^staff_\d{4}-\d{2}-\d{2}\.xlsx$/);

    const exportsList = await request(app)
      .get('/api/rdbms/exports')
      .set('Authorization', `Bearer ${token}`);
    expect(exportsList.status).toBe(200);
    expect(exportsList.body.exports).toHaveLength(1);

    const badPass = await request(app)
      .post(`/api/rdbms/exports/${exportId}/decrypt`)
      .set('Authorization', `Bearer ${token}`)
      .send({ passphrase: 'wrong' });
    expect(badPass.status).toBe(400);

    const decXlsxRes = await request(app)
      .post(`/api/rdbms/exports/${exportId}/decrypt`)
      .set('Authorization', `Bearer ${token}`)
      .send({ passphrase: 'excel-vault-pass' })
      .buffer(true)
      .parse(binaryParser);
    expect(decXlsxRes.status).toBe(200);
    expect(decXlsxRes.headers['content-type']).toContain(
      'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet'
    );

    const wb = new ExcelJS.Workbook();
    await wb.xlsx.load(decXlsxRes.body as Buffer);
    const sheet = wb.getWorksheet('employees');
    expect(sheet).toBeDefined();
    expect(sheet!.rowCount).toBe(9); // 1 header + 8 employee rows
    expect(sheet!.getRow(1).getCell(2).value).toBe('employee_code');
    expect(sheet!.getRow(2).getCell(2).value).toBe('EMP-1001');

    // Download encrypted .xlsx.enc and decrypt via /api/rdbms/decrypt-upload
    const encDownload = await request(app)
      .get(`/api/files/${exportId}/encrypted`)
      .set('Authorization', `Bearer ${token}`)
      .buffer(true)
      .parse(binaryParser);
    expect(encDownload.status).toBe(200);

    const uploadDec = await request(app)
      .post('/api/rdbms/decrypt-upload')
      .set('Authorization', `Bearer ${token}`)
      .field('passphrase', 'excel-vault-pass')
      .attach('file', encDownload.body as Buffer, {
        filename: `${exportRes.body.file.originalFilename}.enc`,
      })
      .buffer(true)
      .parse(binaryParser);
    expect(uploadDec.status).toBe(200);
    const wb2 = new ExcelJS.Workbook();
    await wb2.xlsx.load(uploadDec.body as Buffer);
    expect(wb2.getWorksheet('employees')!.rowCount).toBe(9);
  });

  it('aggregates audit logs and summary reports with filters and breakdowns', async () => {
    const app = makeApp();
    const alice = await registerUser(app, 'alice@example.com', 'Alice');
    const bob = await registerUser(app, 'bob@example.com', 'Bob');

    // Alice: 1 text encrypt + 1 failed text decrypt
    const enc = await request(app)
      .post('/api/crypto/text/encrypt')
      .set('Authorization', `Bearer ${alice.token}`)
      .send({ plainText: 'abc', passphrase: 'p1' });
    await request(app)
      .post('/api/crypto/text/decrypt')
      .set('Authorization', `Bearer ${alice.token}`)
      .send({ encryptedText: enc.body.encryptedText, passphrase: 'wrong' });

    // Bob: 1 excel export-encrypt + 1 successful decrypt
    const exp = await request(app)
      .post('/api/rdbms/tables/inventory_items/export-encrypt')
      .set('Authorization', `Bearer ${bob.token}`)
      .send({ passphrase: 'p2' });
    await request(app)
      .post(`/api/rdbms/exports/${exp.body.file.id}/decrypt`)
      .set('Authorization', `Bearer ${bob.token}`)
      .send({ passphrase: 'p2' });

    const allSummary = await request(app)
      .get('/api/reports/summary')
      .set('Authorization', `Bearer ${alice.token}`);
    expect(allSummary.status).toBe(200);
    expect(allSummary.body.totals).toMatchObject({
      totalOperations: 4,
      encryptions: 2,
      decryptions: 2,
      succeeded: 3,
      failed: 1,
    });
    expect(allSummary.body.bySourceType).toHaveLength(4);
    expect(allSummary.body.byUser).toHaveLength(2);
    expect(allSummary.body.byDate).toHaveLength(1);

    const mineSummary = await request(app)
      .get('/api/reports/summary?scope=mine')
      .set('Authorization', `Bearer ${alice.token}`);
    expect(mineSummary.status).toBe(200);
    expect(mineSummary.body.totals.totalOperations).toBe(2);

    const filteredLogs = await request(app)
      .get('/api/audit/logs?operation=decrypt&status=failed&page=1&pageSize=10')
      .set('Authorization', `Bearer ${alice.token}`);
    expect(filteredLogs.status).toBe(200);
    expect(filteredLogs.body.logs).toHaveLength(1);
    expect(filteredLogs.body.pagination.total).toBe(1);
    expect(filteredLogs.body.logs[0].userEmail).toBe('alice@example.com');
  });
});
