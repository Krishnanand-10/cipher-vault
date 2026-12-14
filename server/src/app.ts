import cors from 'cors';
import express, { type Express } from 'express';
import type { AppConfig } from './config';
import { createAuthMiddleware } from './middleware/auth';
import { AppError, errorHandler } from './middleware/errorHandler';
import { createAuthRouter } from './routes/authRoutes';
import { createFileVaultRouter } from './routes/fileVaultRoutes';
import { createMailRouter } from './routes/mailRoutes';
import { createRdbmsExcelRouter } from './routes/rdbmsExcelRoutes';
import { createReportRouter } from './routes/reportRoutes';
import { createTextCryptoRouter } from './routes/textCryptoRoutes';
import type { SmtpTransportFactory } from './services/mailService';
import type { DbInstance } from './types';

export interface CreateAppOptions {
  db: DbInstance;
  config: AppConfig;
  transportFactory?: SmtpTransportFactory;
}

export function createApp({ db, config, transportFactory }: CreateAppOptions): Express {
  const app = express();

  app.use(
    cors({
      origin: config.clientOrigin,
      credentials: true,
      exposedHeaders: ['Content-Disposition', 'X-Original-Filename'],
    })
  );
  app.use(express.json({ limit: '2mb' }));

  app.get('/api/health', (_req, res) => {
    res.status(200).json({
      status: 'ok',
      timestamp: new Date().toISOString(),
    });
  });

  app.use('/api/auth', createAuthRouter(db, config.jwtSecret));

  const requireAuth = createAuthMiddleware(db, config.jwtSecret);
  app.use('/api/crypto/text', requireAuth, createTextCryptoRouter(db));
  app.use(
    '/api/files',
    requireAuth,
    createFileVaultRouter(db, config.storageDir, config.maxFileSizeBytes)
  );
  app.use('/api/mail', requireAuth, createMailRouter(db, config.smtpSecret, transportFactory));
  app.use(
    '/api/rdbms',
    requireAuth,
    createRdbmsExcelRouter(db, config.storageDir, config.maxFileSizeBytes)
  );
  app.use('/api', requireAuth, createReportRouter(db));

  app.use('/api', (_req, _res, next) => {
    next(new AppError(404, 'NOT_FOUND', 'API endpoint not found'));
  });

  app.use(errorHandler);

  return app;
}
