import type { NextFunction, Request, Response } from 'express';
import multer from 'multer';
import type { ApiErrorPayload } from '../types';

export class AppError extends Error {
  public readonly statusCode: number;
  public readonly code: string;
  public readonly details?: unknown;

  constructor(statusCode: number, code: string, message: string, details?: unknown) {
    super(message);
    this.name = 'AppError';
    this.statusCode = statusCode;
    this.code = code;
    this.details = details;
  }
}

export function errorHandler(
  err: unknown,
  _req: Request,
  res: Response,
  _next: NextFunction
): void {
  if (err instanceof AppError) {
    const body: ApiErrorPayload = {
      error: {
        code: err.code,
        message: err.message,
        ...(err.details !== undefined ? { details: err.details } : {}),
      },
    };
    res.status(err.statusCode).json(body);
    return;
  }

  if (err instanceof multer.MulterError) {
    const message =
      err.code === 'LIMIT_FILE_SIZE'
        ? 'Uploaded file exceeds maximum allowed size of 25 MB'
        : err.message;
    res.status(400).json({
      error: {
        code: 'VALIDATION_ERROR',
        message,
        details: { multerCode: err.code },
      },
    } satisfies ApiErrorPayload);
    return;
  }

  if (err instanceof SyntaxError && 'body' in err) {
    res.status(400).json({
      error: {
        code: 'VALIDATION_ERROR',
        message: 'Malformed JSON request body',
      },
    } satisfies ApiErrorPayload);
    return;
  }

  const message = err instanceof Error ? err.message : 'An unexpected error occurred';
  res.status(500).json({
    error: {
      code: 'INTERNAL_ERROR',
      message,
    },
  } satisfies ApiErrorPayload);
}
