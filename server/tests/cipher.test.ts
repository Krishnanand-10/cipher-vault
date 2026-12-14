import fs from 'fs';
import os from 'os';
import path from 'path';
import { describe, expect, it } from 'vitest';
import {
  ALGORITHM,
  DecryptionError,
  computeKeyFingerprint,
  decryptBuffer,
  decryptText,
  deriveKey,
  encryptBuffer,
  encryptText,
  hashPassword,
  verifyPassword,
} from '../src/crypto/cipher';
import { createDatabase } from '../src/db/connection';
import { applySchema } from '../src/db/schema';
import { seedSampleTables } from '../src/db/seed';

describe('AES-256-GCM cryptography utilities', () => {
  it('encrypts and decrypts CV1 text round-trip including unicode', () => {
    const plain = 'Confidential vault payload 🔐 — line 1\nline 2';
    const passphrase = 'correct-horse-battery-staple';

    const encrypted = encryptText(plain, passphrase);
    expect(encrypted.algorithm).toBe(ALGORITHM);
    expect(encrypted.encryptedText.startsWith('CV1.')).toBe(true);
    expect(encrypted.encryptedText.split('.')).toHaveLength(5);
    expect(encrypted.keyFingerprint).toMatch(/^[0-9a-f]{16}$/);
    expect(encrypted.plainSizeBytes).toBe(Buffer.byteLength(plain, 'utf8'));

    const decrypted = decryptText(encrypted.encryptedText, passphrase);
    expect(decrypted.plainText).toBe(plain);
    expect(decrypted.keyFingerprint).toBe(encrypted.keyFingerprint);
    expect(decrypted.algorithm).toBe(ALGORITHM);
  });

  it('rejects wrong passphrase and tampered CV1 payloads', () => {
    const encrypted = encryptText('secret message', 'right-pass');

    expect(() => decryptText(encrypted.encryptedText, 'wrong-pass')).toThrow(DecryptionError);

    const parts = encrypted.encryptedText.split('.');
    // Flip a character in authTag
    const badTag = parts[3].slice(0, -1) + (parts[3].endsWith('A') ? 'B' : 'A');
    const tampered = [parts[0], parts[1], parts[2], badTag, parts[4]].join('.');
    expect(() => decryptText(tampered, 'right-pass')).toThrow(DecryptionError);

    expect(() => decryptText('CV2.abc.def.ghi.jkl', 'right-pass')).toThrow(DecryptionError);
    expect(() => decryptText('not-even-cv1', 'right-pass')).toThrow(DecryptionError);
  });

  it('encrypts and decrypts CVF1 binary buffers including empty and binary bytes', () => {
    const samples = [
      Buffer.alloc(0),
      Buffer.from([0x00, 0x01, 0xff, 0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]),
      Buffer.alloc(64 * 1024, 0xab),
    ];

    for (const sample of samples) {
      const enc = encryptBuffer(sample, 'binary-passphrase');
      expect(enc.encryptedBuffer.subarray(0, 4).toString('ascii')).toBe('CVF1');
      expect(enc.originalSizeBytes).toBe(sample.length);
      expect(enc.encryptedSizeBytes).toBe(sample.length + 48);
      expect(enc.keyFingerprint).toMatch(/^[0-9a-f]{16}$/);

      const dec = decryptBuffer(enc.encryptedBuffer, 'binary-passphrase');
      expect(dec.plainBuffer.equals(sample)).toBe(true);
      expect(dec.keyFingerprint).toBe(enc.keyFingerprint);
    }
  });

  it('rejects wrong passphrase and corrupted CVF1 buffers', () => {
    const enc = encryptBuffer(Buffer.from('hello binary world'), 'pass-1');

    expect(() => decryptBuffer(enc.encryptedBuffer, 'pass-2')).toThrow(DecryptionError);

    const badMagic = Buffer.from(enc.encryptedBuffer);
    badMagic[0] = 0x58; // 'X'
    expect(() => decryptBuffer(badMagic, 'pass-1')).toThrow(DecryptionError);

    const tamperedBody = Buffer.from(enc.encryptedBuffer);
    tamperedBody[tamperedBody.length - 1] ^= 0xff;
    expect(() => decryptBuffer(tamperedBody, 'pass-1')).toThrow(DecryptionError);

    expect(() => decryptBuffer(Buffer.from('CVF1short'), 'pass-1')).toThrow(DecryptionError);
  });

  it('computes deterministic key fingerprint for a given salt and derived key', () => {
    const salt = Buffer.alloc(16, 7);
    const key = deriveKey('my-pass', salt);
    const fp1 = computeKeyFingerprint(salt, key);
    const fp2 = computeKeyFingerprint(salt, key);
    expect(fp1).toBe(fp2);
    expect(fp1).toMatch(/^[0-9a-f]{16}$/);
  });

  it('hashes and verifies user passwords with scrypt', () => {
    const hash = hashPassword('Str0ngPass!');
    expect(hash.split(':')).toHaveLength(2);
    expect(verifyPassword('Str0ngPass!', hash)).toBe(true);
    expect(verifyPassword('WrongPass!', hash)).toBe(false);
    expect(verifyPassword('Str0ngPass!', 'invalid-hash')).toBe(false);
  });
});

describe('SQLite schema and idempotent sample seeding', () => {
  it('initializes WAL mode, foreign keys, schema, and idempotent seed rows', () => {
    const tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), 'cv-db-test-'));
    const dbPath = path.join(tmpDir, 'test.db');
    const db = createDatabase(dbPath);

    try {
      applySchema(db);
      seedSampleTables(db);
      seedSampleTables(db); // Run twice to confirm idempotency

      const journalMode = db.pragma('journal_mode', { simple: true });
      const fk = db.pragma('foreign_keys', { simple: true });
      expect(String(journalMode).toLowerCase()).toBe('wal');
      expect(fk).toBe(1);

      const empCount = db.prepare<[], { c: number }>('SELECT COUNT(*) AS c FROM employees').get()!.c;
      const txCount = db
        .prepare<[], { c: number }>('SELECT COUNT(*) AS c FROM financial_transactions')
        .get()!.c;
      const invCount = db
        .prepare<[], { c: number }>('SELECT COUNT(*) AS c FROM inventory_items')
        .get()!.c;

      expect(empCount).toBe(8);
      expect(txCount).toBe(8);
      expect(invCount).toBe(8);
    } finally {
      db.close();
      fs.rmSync(tmpDir, { recursive: true, force: true });
    }
  });
});
