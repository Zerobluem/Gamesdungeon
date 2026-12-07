import { env } from './env.js';

export const PLATFORM_SLUGS = {
  STEAM: 'steam',
  EPIC: 'epic',
} as const;

export const OWNERSHIP_TYPES = [
  'purchased',
  'free_giveaway',
  'free_to_play',
  'subscription',
  'manual',
  'unknown',
] as const;

export const PRICE_CACHE_TTL_MS = 1000 * 60 * 60 * 6; // 6 hours
export const CURRENCY_CACHE_TTL_MS = 1000 * 60 * 60 * 12; // 12 hours
export const METADATA_CACHE_TTL_MS = 1000 * 60 * 60 * 24 * 7; // 7 days
export const PRICE_MIN_CONFIDENCE = env.PRICING_MIN_CONFIDENCE;

export const SESSION_COOKIE = 'gv_session';
export const CSRF_COOKIE = 'gv_csrf';

/** Identifies GameVault to external APIs (CheapShark rejects generic UAs). */
export const USER_AGENT = 'GameVault/1.0 (+https://github.com/Zerobluem/Gamesdungeon)';

export const SUPPORTED_CURRENCIES = [
  'USD',
  'EUR',
  'GBP',
  'CAD',
  'AUD',
  'JPY',
  'CHF',
  'SEK',
  'NOK',
  'DKK',
  'PLN',
  'BRL',
  'TND',
] as const;
