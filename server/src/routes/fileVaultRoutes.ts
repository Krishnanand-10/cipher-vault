import crypto from 'crypto';
import fs from 'fs';
import path from 'path';
import { Router } from 'express';
import multer from 'multer';
import { ALGORITHM, decryptBuffer, encryptBuffer } from '../crypto/cipher';
import { AppError } from '../middleware/errorHandler';
import { recordAudit } from '../services/auditService';
import { type EncryptedFileRow, mapEncryptedFileRow } from '../services/rdbmsExcelService';
import type { DbInstance } from '../types';

function sanitizeHeaderFilename(filename: string): string {
  return path.basename(filename).replace(/[\r\n"]/g, '_');
}

export function createFileVaultRouter(
  db: DbInstance,
  storageDir: string,
  maxFileSizeBytes: number
): Router {
  const router = Router();
  const upload = multer({
    storage: multer.memoryStorage(),
    limits: { fileSize: maxFileSizeBytes },
  });

  router.get('/', (req, res, next) => {
    try {
      const sourceType = typeof req.query.sourceType === 'string' ? req.query.sourceType : 'file';
      if (sourceType !== 'file' && sourceType !== 'excel' && sourceType !== 'all') {
        throw new AppError(400, 'VALIDATION_ERROR', 'Invalid sourceType query parameter', {
          field: 'sourceType',
          allowed: ['file', 'excel', 'all'],
        });
      }

      const userId = req.user!.id;
      const rows =
        sourceType === 'all'
          ? db
              .prepare<[string], EncryptedFileRow>(
                'SELECT * FROM encrypted_files WHERE user_id = ? ORDER BY created_at DESC, rowid DESC'
              )
              .all(userId)
          : db
              .prepare<[string, string], EncryptedFileRow>(
                'SELECT * FROM encrypted_files WHERE user_id = ? AND source_type = ? ORDER BY created_at DESC, rowid DESC'
              )
              .all(userId, sourceType);

      res.status(200).json({ files: rows.map(mapEncryptedFileRow) });
    } catch (err) {
      next(err);
    }
  });

  router.post('/encrypt', upload.single('file'), (req, res, next) => {
    try {
      const file = req.file;
      const passphrase = typeof req.body?.passphrase === 'string' ? req.body.passphrase : '';

      if (!file) {
        throw new AppError(400, 'VALIDATION_ERROR', 'File upload is required', {
          field: 'file',
        });
      }
      if (!passphrase) {
        throw new AppError(400, 'VALIDATION_ERROR', 'Passphrase is required', {
          field: 'passphrase',
        });
      }

      const originalFilename = sanitizeHeaderFilename(file.originalname || 'untitled.bin');
      const mimeType = file.mimetype || 'application/octet-stream';
      const encrypted = encryptBuffer(file.buffer, passphrase);

      const id = crypto.randomUUID();
      const storedFilename = `${id}.enc`;

      fs.mkdirSync(storageDir, { recursive: true });
      fs.writeFileSync(path.join(storageDir, storedFilename), encrypted.encryptedBuffer);

      const user = req.user!;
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
        mimeType,
        encrypted.originalSizeBytes,
        encrypted.encryptedSizeBytes,
        ALGORITHM,
        encrypted.keyFingerprint,
        'file',
        null
      );

      recordAudit(db, {
        userId: user.id,
        userEmail: user.email,
        operation: 'encrypt',
        sourceType: 'file',
        artifactName: originalFilename,
        sizeBytes: encrypted.originalSizeBytes,
        algorithm: ALGORITHM,
        keyFingerprint: encrypted.keyFingerprint,
        status: 'success',
      });

      const inserted = db
        .prepare<[string], EncryptedFileRow>('SELECT * FROM encrypted_files WHERE id = ?')
        .get(id)!;

      res.status(201).json({ file: mapEncryptedFileRow(inserted) });
    } catch (err) {
      next(err);
    }
  });

  router.post('/decrypt-upload', upload.single('file'), (req, res, next) => {
    try {
      const file = req.file;
      const passphrase = typeof req.body?.passphrase === 'string' ? req.body.passphrase : '';

      if (!file) {
        throw new AppError(400, 'VALIDATION_ERROR', 'Encrypted file upload is required', {
          field: 'file',
        });
      }
      if (!passphrase) {
        throw new AppError(400, 'VALIDATION_ERROR', 'Passphrase is required', {
          field: 'passphrase',
        });
      }

      const uploadedName = sanitizeHeaderFilename(file.originalname || 'file.enc');
      const restoredName = uploadedName.toLowerCase().endsWith('.enc')
        ? uploadedName.slice(0, -4) || 'decrypted.bin'
        : uploadedName;

      const user = req.user!;
      try {
        const decrypted = decryptBuffer(file.buffer, passphrase);

        recordAudit(db, {
          userId: user.id,
          userEmail: user.email,
          operation: 'decrypt',
          sourceType: 'file',
          artifactName: restoredName,
          sizeBytes: decrypted.plainSizeBytes,
          algorithm: ALGORITHM,
          keyFingerprint: decrypted.keyFingerprint,
          status: 'success',
        });

        res.setHeader('Content-Type', 'application/octet-stream');
        res.setHeader('Content-Disposition', `attachment; filename="${restoredName}"`);
        res.setHeader('X-Original-Filename', restoredName);
        res.status(200).send(decrypted.plainBuffer);
      } catch (err) {
        const errorMessage =
          err instanceof Error ? err.message : 'Invalid passphrase or corrupted ciphertext';

        recordAudit(db, {
          userId: user.id,
          userEmail: user.email,
          operation: 'decrypt',
          sourceType: 'file',
          artifactName: uploadedName,
          sizeBytes: file.buffer.length,
          algorithm: ALGORITHM,
          keyFingerprint: null,
          status: 'failed',
          errorMessage,
        });

        throw new AppError(400, 'DECRYPTION_FAILED', 'Invalid passphrase or corrupted ciphertext');
      }
    } catch (err) {
      next(err);
    }
  });

  router.get('/:id/encrypted', (req, res, next) => {
    try {
      const row = db
        .prepare<[string], EncryptedFileRow>('SELECT * FROM encrypted_files WHERE id = ?')
        .get(req.params.id);

      if (!row) {
        throw new AppError(404, 'NOT_FOUND', 'Encrypted file not found');
      }
      if (row.user_id !== req.user!.id) {
        throw new AppError(403, 'FORBIDDEN', 'You do not have access to this file');
      }

      const filePath = path.join(storageDir, row.stored_filename);
      if (!fs.existsSync(filePath)) {
        throw new AppError(404, 'NOT_FOUND', 'Encrypted artifact missing from storage');
      }

      const encryptedBuffer = fs.readFileSync(filePath);
      const downloadName = `${sanitizeHeaderFilename(row.original_filename)}.enc`;

      res.setHeader('Content-Type', 'application/octet-stream');
      res.setHeader('Content-Disposition', `attachment; filename="${downloadName}"`);
      res.status(200).send(encryptedBuffer);
    } catch (err) {
      next(err);
    }
  });

  router.post('/:id/decrypt', (req, res, next) => {
    try {
      const passphrase = typeof req.body?.passphrase === 'string' ? req.body.passphrase : '';
      if (!passphrase) {
        throw new AppError(400, 'VALIDATION_ERROR', 'Passphrase is required', {
          field: 'passphrase',
        });
      }

      const row = db
        .prepare<[string], EncryptedFileRow>('SELECT * FROM encrypted_files WHERE id = ?')
        .get(req.params.id);

      if (!row) {
        throw new AppError(404, 'NOT_FOUND', 'Encrypted file not found');
      }
      if (row.user_id !== req.user!.id) {
        throw new AppError(403, 'FORBIDDEN', 'You do not have access to this file');
      }

      const filePath = path.join(storageDir, row.stored_filename);
      if (!fs.existsSync(filePath)) {
        throw new AppError(404, 'NOT_FOUND', 'Encrypted artifact missing from storage');
      }

      const encryptedBuffer = fs.readFileSync(filePath);
      const user = req.user!;

      try {
        const decrypted = decryptBuffer(encryptedBuffer, passphrase);
        const safeName = sanitizeHeaderFilename(row.original_filename);

        recordAudit(db, {
          userId: user.id,
          userEmail: user.email,
          operation: 'decrypt',
          sourceType: row.source_type,
          artifactName: row.original_filename,
          sizeBytes: decrypted.plainSizeBytes,
          algorithm: ALGORITHM,
          keyFingerprint: decrypted.keyFingerprint,
          status: 'success',
        });

        res.setHeader('Content-Type', row.mime_type || 'application/octet-stream');
        res.setHeader('Content-Disposition', `attachment; filename="${safeName}"`);
        res.setHeader('X-Original-Filename', safeName);
        res.status(200).send(decrypted.plainBuffer);
      } catch (err) {
        const errorMessage =
          err instanceof Error ? err.message : 'Invalid passphrase or corrupted ciphertext';

        recordAudit(db, {
          userId: user.id,
          userEmail: user.email,
          operation: 'decrypt',
          sourceType: row.source_type,
          artifactName: row.original_filename,
          sizeBytes: row.encrypted_size_bytes,
          algorithm: ALGORITHM,
          keyFingerprint: null,
          status: 'failed',
          errorMessage,
        });

        throw new AppError(400, 'DECRYPTION_FAILED', 'Invalid passphrase or corrupted ciphertext');
      }
    } catch (err) {
      next(err);
    }
  });

  router.delete('/:id', (req, res, next) => {
    try {
      const row = db
        .prepare<[string], EncryptedFileRow>('SELECT * FROM encrypted_files WHERE id = ?')
        .get(req.params.id);

      if (!row) {
        throw new AppError(404, 'NOT_FOUND', 'Encrypted file not found');
      }
      if (row.user_id !== req.user!.id) {
        throw new AppError(403, 'FORBIDDEN', 'You do not have access to this file');
      }

      db.prepare('DELETE FROM encrypted_files WHERE id = ?').run(row.id);

      const filePath = path.join(storageDir, row.stored_filename);
      if (fs.existsSync(filePath)) {
        fs.unlinkSync(filePath);
      }

      res.status(200).json({ deleted: true, id: row.id });
    } catch (err) {
      next(err);
    }
  });

  return router;
}
