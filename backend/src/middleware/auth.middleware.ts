import { NextFunction, Request, Response } from 'express';
import jwt from 'jsonwebtoken';
import { env } from '../config/env.js';
import { UserRepository } from '../repositories/user.repository.js';
import { AppError } from '../utils/app-error.js';
import { AuthenticatedUser } from '../types/express.d.js';

const userRepo = new UserRepository();

export async function authMiddleware(
  req: Request,
  _res: Response,
  next: NextFunction
): Promise<void> {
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

  let payload: AuthenticatedUser & { iat?: number; exp?: number };
  try {
    payload = jwt.verify(token, env.JWT_SECRET) as AuthenticatedUser & {
      iat?: number;
      exp?: number;
    };
  } catch {
    next(new AppError(401, 'INVALID_TOKEN', 'Authentication token is invalid or expired.'));
    return;
  }

  if (!payload?.id || !payload?.email) {
    next(new AppError(401, 'INVALID_TOKEN', 'Invalid authentication token payload.'));
    return;
  }

  try {
    // JWTs are stateless: without this check a token for a deleted account
    // would stay valid until it expires.
    const user = await userRepo.findById(payload.id);
    if (!user) {
      next(new AppError(401, 'USER_NOT_FOUND', 'The account for this token no longer exists.'));
      return;
    }

    req.user = {
      id: user.id,
      username: user.username,
      email: user.email,
    };
    next();
  } catch (err) {
    next(err);
  }
}
