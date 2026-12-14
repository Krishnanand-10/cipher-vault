import { Router } from 'express';
import { ALGORITHM, decryptText, encryptText } from '../crypto/cipher';
import { AppError } from '../middleware/errorHandler';
import { recordAudit } from '../services/auditService';
import type { DbInstance } from '../types';

export function createTextCryptoRouter(db: DbInstance): Router {
  const router = Router();

  router.post('/encrypt', (req, res, next) => {
    try {
      const { plainText, passphrase } = (req.body ?? {}) as Record<string, unknown>;

      if (typeof plainText !== 'string' || plainText.length === 0) {
        throw new AppError(400, 'VALIDATION_ERROR', 'plainText must be a non-empty string', {
          field: 'plainText',
        });
      }
      if (typeof passphrase !== 'string' || passphrase.length === 0) {
        throw new AppError(400, 'VALIDATION_ERROR', 'passphrase must be a non-empty string', {
          field: 'passphrase',
        });
      }

      const result = encryptText(plainText, passphrase);
      const user = req.user!;

      recordAudit(db, {
        userId: user.id,
        userEmail: user.email,
        operation: 'encrypt',
        sourceType: 'text',
        artifactName: 'text-payload',
        sizeBytes: result.plainSizeBytes,
        algorithm: result.algorithm,
        keyFingerprint: result.keyFingerprint,
        status: 'success',
      });

      res.status(200).json(result);
    } catch (err) {
      next(err);
    }
  });

  router.post('/decrypt', (req, res, next) => {
    try {
      const { encryptedText, passphrase } = (req.body ?? {}) as Record<string, unknown>;

      if (typeof encryptedText !== 'string' || encryptedText.trim().length === 0) {
        throw new AppError(400, 'VALIDATION_ERROR', 'encryptedText must be a non-empty string', {
          field: 'encryptedText',
        });
      }
      if (typeof passphrase !== 'string' || passphrase.length === 0) {
        throw new AppError(400, 'VALIDATION_ERROR', 'passphrase must be a non-empty string', {
          field: 'passphrase',
        });
      }

      const user = req.user!;
      try {
        const result = decryptText(encryptedText, passphrase);

        recordAudit(db, {
          userId: user.id,
          userEmail: user.email,
          operation: 'decrypt',
          sourceType: 'text',
          artifactName: 'text-payload',
          sizeBytes: result.plainSizeBytes,
          algorithm: result.algorithm,
          keyFingerprint: result.keyFingerprint,
          status: 'success',
        });

        res.status(200).json(result);
      } catch (err) {
        const errorMessage =
          err instanceof Error ? err.message : 'Invalid passphrase or corrupted ciphertext';

        recordAudit(db, {
          userId: user.id,
          userEmail: user.email,
          operation: 'decrypt',
          sourceType: 'text',
          artifactName: 'text-payload',
          sizeBytes: Buffer.byteLength(encryptedText, 'utf8'),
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

  return router;
}
