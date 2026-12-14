import crypto from 'crypto';
import { Router } from 'express';
import { hashPassword, verifyPassword } from '../crypto/cipher';
import { createAuthMiddleware, signAuthToken } from '../middleware/auth';
import { AppError } from '../middleware/errorHandler';
import type { DbInstance, UserRecord } from '../types';

const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

interface UserRow {
  id: string;
  email: string;
  display_name: string;
  password_hash: string;
  created_at: string;
}

function mapUserRow(row: UserRow): UserRecord {
  return {
    id: row.id,
    email: row.email,
    displayName: row.display_name,
    createdAt: row.created_at,
  };
}

export function createAuthRouter(db: DbInstance, jwtSecret: string): Router {
  const router = Router();
  const requireAuth = createAuthMiddleware(db, jwtSecret);

  router.post('/register', (req, res, next) => {
    try {
      const { email, displayName, password } = (req.body ?? {}) as Record<string, unknown>;

      const cleanEmail = typeof email === 'string' ? email.trim().toLowerCase() : '';
      const cleanDisplayName = typeof displayName === 'string' ? displayName.trim() : '';
      const rawPassword = typeof password === 'string' ? password : '';

      if (!cleanEmail || !EMAIL_RE.test(cleanEmail)) {
        throw new AppError(400, 'VALIDATION_ERROR', 'A valid email address is required', {
          field: 'email',
        });
      }
      if (!cleanDisplayName) {
        throw new AppError(400, 'VALIDATION_ERROR', 'Display name is required', {
          field: 'displayName',
        });
      }
      if (rawPassword.length < 8) {
        throw new AppError(400, 'VALIDATION_ERROR', 'Password must be at least 8 characters', {
          field: 'password',
        });
      }

      const existing = db
        .prepare<[string], { id: string }>('SELECT id FROM users WHERE LOWER(email) = LOWER(?)')
        .get(cleanEmail);

      if (existing) {
        throw new AppError(409, 'EMAIL_EXISTS', 'An account with this email already exists');
      }

      const id = crypto.randomUUID();
      const passwordHash = hashPassword(rawPassword);

      db.prepare(
        'INSERT INTO users (id, email, display_name, password_hash) VALUES (?, ?, ?, ?)'
      ).run(id, cleanEmail, cleanDisplayName, passwordHash);

      const created = db
        .prepare<[string], UserRow>('SELECT * FROM users WHERE id = ?')
        .get(id)!;
      const user = mapUserRow(created);
      const token = signAuthToken(
        { id: user.id, email: user.email, displayName: user.displayName },
        jwtSecret
      );

      res.status(201).json({ token, user });
    } catch (err) {
      next(err);
    }
  });

  router.post('/login', (req, res, next) => {
    try {
      const { email, password } = (req.body ?? {}) as Record<string, unknown>;
      const cleanEmail = typeof email === 'string' ? email.trim().toLowerCase() : '';
      const rawPassword = typeof password === 'string' ? password : '';

      if (!cleanEmail || !rawPassword) {
        throw new AppError(400, 'VALIDATION_ERROR', 'Email and password are required', {
          field: !cleanEmail ? 'email' : 'password',
        });
      }

      const row = db
        .prepare<[string], UserRow>('SELECT * FROM users WHERE LOWER(email) = LOWER(?)')
        .get(cleanEmail);

      if (!row || !verifyPassword(rawPassword, row.password_hash)) {
        throw new AppError(401, 'INVALID_CREDENTIALS', 'Invalid email or password');
      }

      const user = mapUserRow(row);
      const token = signAuthToken(
        { id: user.id, email: user.email, displayName: user.displayName },
        jwtSecret
      );

      res.status(200).json({ token, user });
    } catch (err) {
      next(err);
    }
  });

  router.get('/me', requireAuth, (req, res, next) => {
    try {
      const row = db
        .prepare<[string], UserRow>('SELECT * FROM users WHERE id = ?')
        .get(req.user!.id);

      if (!row) {
        throw new AppError(401, 'UNAUTHORIZED', 'User not found');
      }

      res.status(200).json({ user: mapUserRow(row) });
    } catch (err) {
      next(err);
    }
  });

  return router;
}
