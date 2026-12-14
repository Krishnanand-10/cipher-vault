import path from 'path';
import { Router } from 'express';
import multer from 'multer';
import { AppError } from '../middleware/errorHandler';
import {
  XLSX_MIME_TYPE,
  decryptStoredExcelExport,
  decryptUploadedExcel,
  exportAndEncryptTable,
  listAllowedTables,
  listExcelExports,
  previewTable,
} from '../services/rdbmsExcelService';
import type { DbInstance } from '../types';

function sanitizeHeaderFilename(filename: string): string {
  return path.basename(filename).replace(/[\r\n"]/g, '_');
}

export function createRdbmsExcelRouter(
  db: DbInstance,
  storageDir: string,
  maxFileSizeBytes: number
): Router {
  const router = Router();
  const upload = multer({
    storage: multer.memoryStorage(),
    limits: { fileSize: maxFileSizeBytes },
  });

  router.get('/tables', (_req, res, next) => {
    try {
      const tables = listAllowedTables(db);
      res.status(200).json({ tables });
    } catch (err) {
      next(err);
    }
  });

  router.get('/tables/:tableName/preview', (req, res, next) => {
    try {
      const limit = req.query.limit !== undefined ? Number(req.query.limit) : undefined;
      const preview = previewTable(db, req.params.tableName, limit);
      res.status(200).json(preview);
    } catch (err) {
      next(err);
    }
  });

  router.post('/tables/:tableName/export-encrypt', async (req, res, next) => {
    try {
      const passphrase = typeof req.body?.passphrase === 'string' ? req.body.passphrase : '';
      const filenamePrefix =
        typeof req.body?.filenamePrefix === 'string' ? req.body.filenamePrefix : undefined;

      const file = await exportAndEncryptTable(
        db,
        storageDir,
        req.user!,
        req.params.tableName,
        passphrase,
        filenamePrefix
      );
      res.status(201).json({ file });
    } catch (err) {
      next(err);
    }
  });

  router.get('/exports', (req, res, next) => {
    try {
      const exportsList = listExcelExports(db, req.user!.id);
      res.status(200).json({ exports: exportsList });
    } catch (err) {
      next(err);
    }
  });

  router.post('/exports/:id/decrypt', (req, res, next) => {
    try {
      const passphrase = typeof req.body?.passphrase === 'string' ? req.body.passphrase : '';
      const result = decryptStoredExcelExport(
        db,
        storageDir,
        req.user!,
        req.params.id,
        passphrase
      );

      const safeName = sanitizeHeaderFilename(result.originalFilename);
      res.setHeader('Content-Type', XLSX_MIME_TYPE);
      res.setHeader('Content-Disposition', `attachment; filename="${safeName}"`);
      res.setHeader('X-Original-Filename', safeName);
      res.status(200).send(result.buffer);
    } catch (err) {
      next(err);
    }
  });

  router.post('/decrypt-upload', upload.single('file'), (req, res, next) => {
    try {
      const file = req.file;
      const passphrase = typeof req.body?.passphrase === 'string' ? req.body.passphrase : '';

      if (!file) {
        throw new AppError(400, 'VALIDATION_ERROR', 'Encrypted Excel file upload is required', {
          field: 'file',
        });
      }

      const result = decryptUploadedExcel(
        db,
        req.user!,
        file.buffer,
        file.originalname || 'export.xlsx.enc',
        passphrase
      );

      const safeName = sanitizeHeaderFilename(result.restoredFilename);
      res.setHeader('Content-Type', XLSX_MIME_TYPE);
      res.setHeader('Content-Disposition', `attachment; filename="${safeName}"`);
      res.setHeader('X-Original-Filename', safeName);
      res.status(200).send(result.buffer);
    } catch (err) {
      next(err);
    }
  });

  return router;
}
