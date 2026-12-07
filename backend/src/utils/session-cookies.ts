import crypto from 'node:crypto';
import { Response } from 'express';
import { CSRF_COOKIE, SESSION_COOKIE } from '../config/constants.js';
import { env } from '../config/env.js';

function baseCookieOptions() {
  return {
    path: '/',
    sameSite: 'lax' as const,
    secure: env.COOKIE_SECURE,
  };
}

export function setSessionCookies(
  res: Response,
  data: { token: string; csrfToken: string; expiresInMs: number }
): void {
  res.cookie(SESSION_COOKIE, data.token, {
    ...baseCookieOptions(),
    httpOnly: true,
    maxAge: data.expiresInMs,
  });
  res.cookie(CSRF_COOKIE, data.csrfToken, {
    ...baseCookieOptions(),
    httpOnly: false,
    maxAge: data.expiresInMs,
  });
}

export function ensureCsrfCookie(res: Response, expiresInMs: number): string {
  const token = crypto.randomBytes(32).toString('hex');
  res.cookie(CSRF_COOKIE, token, {
    ...baseCookieOptions(),
    httpOnly: false,
    maxAge: expiresInMs,
  });
  return token;
}

export function clearSessionCookies(res: Response): void {
  res.clearCookie(SESSION_COOKIE, { ...baseCookieOptions(), httpOnly: true });
  res.clearCookie(CSRF_COOKIE, { ...baseCookieOptions(), httpOnly: false });
}
