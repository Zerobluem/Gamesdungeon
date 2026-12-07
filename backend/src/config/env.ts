import path from 'node:path';
import dotenv from 'dotenv';
import { BACKEND_ROOT, REPO_ROOT } from './paths.js';

// The repository-root .env is canonical (see README). backend/.env is still
// loaded for backwards compatibility, but values from the root file win.
dotenv.config({ path: path.join(REPO_ROOT, '.env') });
dotenv.config({ path: path.join(BACKEND_ROOT, '.env') });

function resolveJwtSecret(): string {
  const configured = process.env.JWT_SECRET?.trim();
  if (configured) return configured;

  if (process.env.NODE_ENV === 'production') {
    throw new Error(
      '[GameVault] JWT_SECRET is required in production. Set it in the environment or in .env.'
    );
  }

  console.warn(
    '[GameVault] JWT_SECRET is not set. Using an insecure development-only secret; do not deploy this.'
  );
  return 'gamevault-development-only-insecure-secret';
}

export const env = {
  PORT: Number(process.env.PORT || 4000),
  NODE_ENV: process.env.NODE_ENV || 'development',
  APP_URL: (process.env.APP_URL || '').replace(/\/+$/, ''),
  FRONTEND_URL: (process.env.FRONTEND_URL || 'http://localhost:4200').replace(/\/+$/, ''),
  CORS_EXTRA_ORIGINS: (process.env.CORS_EXTRA_ORIGINS || '')
    .split(',')
    .map((origin) => origin.trim().replace(/\/+$/, ''))
    .filter(Boolean),

  DATABASE_HOST: process.env.DATABASE_HOST?.trim() || '',
  DATABASE_PORT: Number(process.env.DATABASE_PORT || 3306),
  DATABASE_NAME: process.env.DATABASE_NAME?.trim() || 'gamevault',
  DATABASE_USER: process.env.DATABASE_USER?.trim() || '',
  DATABASE_PASSWORD: process.env.DATABASE_PASSWORD || '',
  DATABASE_SSL: process.env.DATABASE_SSL === 'true',
  DATABASE_SSL_REJECT_UNAUTHORIZED: process.env.DATABASE_SSL_REJECT_UNAUTHORIZED !== 'false',
  DATABASE_ALLOW_PUBLIC_KEY_RETRIEVAL:
    process.env.DATABASE_ALLOW_PUBLIC_KEY_RETRIEVAL === 'true',
  // When true, a MySQL connection failure aborts startup instead of falling
  // back to the embedded database (used by the production Docker stack).
  DATABASE_REQUIRED: process.env.DATABASE_REQUIRED === 'true',

  JWT_SECRET: resolveJwtSecret(),
  JWT_EXPIRES_IN: process.env.JWT_EXPIRES_IN?.trim() || '7d',
  COOKIE_SECURE: process.env.COOKIE_SECURE
    ? process.env.COOKIE_SECURE === 'true'
    : process.env.NODE_ENV === 'production',

  STEAM_API_KEY: process.env.STEAM_API_KEY?.trim() || '',
  STEAM_OPENID_RETURN_URL: process.env.STEAM_OPENID_RETURN_URL?.trim() || '',
  RAWG_API_KEY: process.env.RAWG_API_KEY?.trim() || '',
  EGDATA_API_BASE_URL: (process.env.EGDATA_API_BASE_URL || 'https://api.egdata.app').replace(
    /\/+$/,
    ''
  ),
  ITAD_API_KEY: process.env.ITAD_API_KEY?.trim() || '',
  PRICING_REGION: (process.env.PRICING_REGION || 'US').toUpperCase(),
  PRICING_MIN_CONFIDENCE: Number(process.env.PRICING_MIN_CONFIDENCE || 0.8),
  // Per-provider request pacing. ITAD publishes 1000 requests / 5 minutes and
  // EGDATA 1000 requests / hour; CheapShark has no published quota.
  ITAD_RATE_LIMIT_MAX: Number(process.env.ITAD_RATE_LIMIT_MAX || 1000),
  ITAD_RATE_LIMIT_WINDOW_MS: Number(process.env.ITAD_RATE_LIMIT_WINDOW_MS || 300000),
  EGDATA_RATE_LIMIT_MAX: Number(process.env.EGDATA_RATE_LIMIT_MAX || 1000),
  EGDATA_RATE_LIMIT_WINDOW_MS: Number(process.env.EGDATA_RATE_LIMIT_WINDOW_MS || 3600000),
  CHEAPSHARK_MIN_INTERVAL_MS: Number(process.env.CHEAPSHARK_MIN_INTERVAL_MS || 1000),
  CHEAPSHARK_API_BASE_URL: (
    process.env.CHEAPSHARK_API_BASE_URL || 'https://www.cheapshark.com/api/1.0'
  ).replace(/\/+$/, ''),
  FRANKFURTER_API_BASE_URL: (
    process.env.FRANKFURTER_API_BASE_URL || 'https://api.frankfurter.app'
  ).replace(/\/+$/, ''),
};
