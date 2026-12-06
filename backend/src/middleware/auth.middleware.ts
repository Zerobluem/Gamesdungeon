import { NextFunction, Request, Response } from 'express';
import jwt from 'jsonwebtoken';
import { env } from '../config/env.js';
import { AppError } from '../utils/app-error.js';
import { AuthenticatedUser } from '../types/express.d.js';

export function authMiddleware(req: Request, _res: Response, next: NextFunction): void {
  const header = req.headers.authorization;
  if (!header || !header.startsWith('Bearer ')) {
    next(new AppError(401, 'UNAUTHORIZED', 'Authentication token is required.'));
    return;
  }

  const token = header.slice(7).trim();
  if (!token) {
    next(new AppError(401, 'UNAUTHORIZED', 'Authentication token is empty.'));
    return;
  }

  try {
    const payload = jwt.verify(token, env.JWT_SECRET) as AuthenticatedUser & { iat?: number; exp?: number };
    if (!payload?.id || !payload?.email) {
      next(new AppError(401, 'INVALID_TOKEN', 'Invalid authentication token payload.'));
      return;
    }
    req.user = {
      id: payload.id,
      username: payload.username,
      email: payload.email,
    };
    next();
  } catch {
    next(new AppError(401, 'INVALID_TOKEN', 'Authentication token is invalid or expired.'));
  }
}
