import { Router } from 'express';
import {
  type SmtpTransportFactory,
  type UpsertSmtpSettingsInput,
  decryptMailById,
  getInbox,
  getOutbox,
  getSmtpSettings,
  sendEncryptedMail,
  upsertSmtpSettings,
} from '../services/mailService';
import type { DbInstance } from '../types';

export function createMailRouter(
  db: DbInstance,
  smtpSecret: string,
  transportFactory?: SmtpTransportFactory
): Router {
  const router = Router();

  router.get('/inbox', (req, res, next) => {
    try {
      const messages = getInbox(db, req.user!.email);
      res.status(200).json({ messages });
    } catch (err) {
      next(err);
    }
  });

  router.get('/outbox', (req, res, next) => {
    try {
      const messages = getOutbox(db, req.user!.id);
      res.status(200).json({ messages });
    } catch (err) {
      next(err);
    }
  });

  router.post('/send', async (req, res, next) => {
    try {
      const body = (req.body ?? {}) as {
        recipientEmail?: unknown;
        subject?: unknown;
        body?: unknown;
        passphrase?: unknown;
      };
      const message = await sendEncryptedMail(
        db,
        req.user!,
        smtpSecret,
        {
          recipientEmail: body.recipientEmail as string,
          subject: body.subject as string,
          body: body.body as string,
          passphrase: body.passphrase as string,
        },
        transportFactory
      );
      res.status(201).json({ message });
    } catch (err) {
      next(err);
    }
  });

  router.post('/:id/decrypt', (req, res, next) => {
    try {
      const passphrase = typeof req.body?.passphrase === 'string' ? req.body.passphrase : '';
      const result = decryptMailById(db, req.user!, req.params.id, passphrase);
      res.status(200).json(result);
    } catch (err) {
      next(err);
    }
  });

  router.get('/smtp-settings', (req, res, next) => {
    try {
      const settings = getSmtpSettings(db, req.user!.id);
      res.status(200).json({ settings });
    } catch (err) {
      next(err);
    }
  });

  router.put('/smtp-settings', (req, res, next) => {
    try {
      const body = (req.body ?? {}) as UpsertSmtpSettingsInput;
      const settings = upsertSmtpSettings(db, req.user!.id, smtpSecret, body);
      res.status(200).json({ settings });
    } catch (err) {
      next(err);
    }
  });

  return router;
}
