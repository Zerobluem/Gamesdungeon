import crypto from 'node:crypto';
import { NextFunction, Request, Response } from 'express';
import jwt from 'jsonwebtoken';
import { CSRF_COOKIE, SESSION_COOKIE } from '../config/constants.js';
import { env } from '../config/env.js';
import { SessionRepository } from '../repositories/session.repository.js';
import { UserRepository } from '../repositories/user.repository.js';
import { AppError } from '../utils/app-error.js';
import { parseCookieHeader } from '../utils/cookies.js';
import { AuthenticatedUser } from '../types/express.d.js';

const userRepo = new UserRepository();
const sessionRepo = new SessionRepository();

const UNSAFE_METHODS = new Set(['POST', 'PUT', 'PATCH', 'DELETE']);

function tokensMatch(a: string, b: string): boolean {
  const bufA = Buffer.from(a);
  const bufB = Buffer.from(b);
  return bufA.length === bufB.length && crypto.timingSafeEqual(bufA, bufB);
}

/**
 * Authenticates a request from the HttpOnly session cookie (browser) or a
 * Bearer token (API clients). Cookie-authenticated mutations additionally
 * require a double-submit CSRF header.
 */
export async function authMiddleware(
  req: Request,
  _res: Response,
  next: NextFunction
): Promise<void> {
  const cookies = parseCookieHeader(req.headers.cookie);
  const cookieToken = cookies[SESSION_COOKIE];
  const header = req.headers.authorization;
  const bearerToken = header?.startsWith('Bearer ') ? header.slice(7).trim() : '';
  const token = cookieToken || bearerToken;
  const usingCookie = Boolean(cookieToken);

  if (!token) {
    next(new AppError(401, 'UNAUTHORIZED', 'Authentication is required.'));
    return;
  }

  let payload: AuthenticatedUser & { sid?: string; iat?: number; exp?: number };
  try {
    payload = jwt.verify(token, env.JWT_SECRET) as AuthenticatedUser & {
      sid?: string;
      iat?: number;
      exp?: number;
    };
  } catch {
    next(new AppError(401, 'INVALID_TOKEN', 'Authentication token is invalid or expired.'));
    return;
  }

  if (!payload?.id || !payload?.email || !payload?.sid) {
    next(new AppError(401, 'INVALID_TOKEN', 'Invalid authentication token payload.'));
    return;
  }

  if (usingCookie && UNSAFE_METHODS.has(req.method)) {
    const cookieCsrf = cookies[CSRF_COOKIE];
    const headerCsrf = req.headers['x-csrf-token'];
    if (
      !cookieCsrf ||
      typeof headerCsrf !== 'string' ||
      !headerCsrf ||
      !tokensMatch(cookieCsrf, headerCsrf)
    ) {
      next(new AppError(403, 'CSRF_TOKEN_INVALID', 'CSRF validation failed. Reload and try again.'));
      return;
    }
  }

  try {
    const session = await sessionRepo.findActiveById(payload.sid);
    if (!session || session.user_id !== payload.id) {
      next(new AppError(401, 'SESSION_REVOKED', 'This session is no longer valid. Sign in again.'));
      return;
    }

    // JWTs are stateless: without this check a token for a deleted account
    // would stay valid until it expires.
    const user = await userRepo.findById(payload.id);
    if (!user) {
      next(new AppError(401, 'USER_NOT_FOUND', 'The account for this token no longer exists.'));
      return;
    }

    req.user = { id: user.id, username: user.username, email: user.email };
    req.sessionId = payload.sid;
    next();
  } catch (err) {
    next(err);
  }
}
