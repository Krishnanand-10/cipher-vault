import type { NextFunction, Request, Response } from 'express';
import jwt from 'jsonwebtoken';
import type { AuthUser, DbInstance } from '../types';
import { AppError } from './errorHandler';

declare global {
  namespace Express {
    interface Request {
      user?: AuthUser;
    }
  }
}

interface JwtPayload {
  sub: string;
  email: string;
  displayName: string;
}

export function signAuthToken(user: AuthUser, jwtSecret: string): string {
  const payload: JwtPayload = {
    sub: user.id,
    email: user.email,
    displayName: user.displayName,
  };
  return jwt.sign(payload, jwtSecret, { algorithm: 'HS256', expiresIn: '24h' });
}

export function createAuthMiddleware(db: DbInstance, jwtSecret: string) {
  const findUserStmt = db.prepare<[string], { id: string; email: string; display_name: string }>(
    'SELECT id, email, display_name FROM users WHERE id = ?'
  );

  return function requireAuth(req: Request, _res: Response, next: NextFunction): void {
    const authHeader = req.headers.authorization;
    if (!authHeader || !authHeader.startsWith('Bearer ')) {
      next(new AppError(401, 'UNAUTHORIZED', 'Missing or invalid Authorization header'));
      return;
    }

    const token = authHeader.slice('Bearer '.length).trim();
    if (!token) {
      next(new AppError(401, 'UNAUTHORIZED', 'Missing bearer token'));
      return;
    }

    try {
      const decoded = jwt.verify(token, jwtSecret, { algorithms: ['HS256'] }) as JwtPayload;
      if (!decoded || typeof decoded.sub !== 'string') {
        next(new AppError(401, 'UNAUTHORIZED', 'Invalid access token'));
        return;
      }

      const row = findUserStmt.get(decoded.sub);
      if (!row) {
        next(new AppError(401, 'UNAUTHORIZED', 'Authenticated user no longer exists'));
        return;
      }

      req.user = {
        id: row.id,
        email: row.email,
        displayName: row.display_name,
      };
      next();
    } catch {
      next(new AppError(401, 'UNAUTHORIZED', 'Invalid or expired access token'));
    }
  };
}
