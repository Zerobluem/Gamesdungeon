import { NextFunction, Request, Response } from 'express';
import { AppError } from '../utils/app-error.js';

export function errorMiddleware(
  err: unknown,
  _req: Request,
  res: Response,
  _next: NextFunction
): void {
  if (err instanceof AppError) {
    res.status(err.statusCode).json({
      success: false,
      message: err.message,
      error: {
        code: err.code,
        ...(err.details !== undefined ? { details: err.details } : {}),
      },
    });
    return;
  }

  if (err && typeof err === 'object' && 'code' in err && (err as { code: string }).code === 'LIMIT_FILE_SIZE') {
    res.status(413).json({
      success: false,
      message: 'Uploaded file exceeds the 5 MB limit.',
      error: { code: 'FILE_TOO_LARGE' },
    });
    return;
  }

  console.error('[GameVault Error]', err instanceof Error ? err.message : String(err));
  res.status(500).json({
    success: false,
    message: 'An unexpected internal error occurred.',
    error: {
      code: 'INTERNAL_SERVER_ERROR',
    },
  });
}
