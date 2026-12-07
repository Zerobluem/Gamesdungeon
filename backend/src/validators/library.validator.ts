import { z } from 'zod';
import { OWNERSHIP_TYPES, SUPPORTED_CURRENCIES } from '../config/constants.js';

export const manualGameSchema = z.object({
  title: z.string().trim().min(1, 'Title is required.').max(255),
  platform: z.enum(['steam', 'epic']).default('epic'),
  externalId: z.string().trim().max(128).optional(),
  ownershipType: z.enum(OWNERSHIP_TYPES).default('manual'),
  playtimeMinutes: z.number().int().min(0).max(2000000).nullable().optional(),
  installationStatus: z.enum(['installed', 'not_installed', 'unknown']).default('unknown'),
  purchasePrice: z.number().min(0).max(10000).nullable().optional(),
  purchaseCurrency: z.enum(SUPPORTED_CURRENCIES).nullable().optional(),
  acquiredAt: z.string().regex(/^\d{4}-\d{2}-\d{2}$/).nullable().optional(),
  genres: z.array(z.string().trim().max(50)).max(10).optional(),
});

export const epicConfirmImportSchema = z.object({
  items: z
    .array(
      z.object({
        externalId: z.string().trim().max(128).optional(),
        title: z.string().trim().min(1).max(255),
        playtimeMinutes: z.number().int().min(0).max(2000000).nullable().optional(),
        ownershipType: z.enum(OWNERSHIP_TYPES).default('purchased'),
        acquiredAt: z.string().nullable().optional(),
        matchedGameId: z.string().uuid().nullable().optional(),
        coverImage: z.string().url().nullable().optional(),
      })
    )
    .min(1, 'At least one game is required to import.')
    .max(2000),
});

export const updateLibraryGameSchema = z.object({
  platformId: z.number().int().positive().optional(),
  ownershipType: z.enum(OWNERSHIP_TYPES).optional(),
  playtimeMinutes: z.number().int().min(0).max(2000000).nullable().optional(),
  installationStatus: z.enum(['installed', 'not_installed', 'unknown']).optional(),
  purchasePrice: z.number().min(0).max(10000).nullable().optional(),
  purchaseCurrency: z.enum(SUPPORTED_CURRENCIES).nullable().optional(),
});

export const genericImportItemSchema = z.object({
  externalId: z.string().trim().min(1).max(128),
  title: z.string().trim().min(1).max(255),
  platform: z.enum(['steam', 'epic']).optional(),
  playtimeMinutes: z.number().int().min(0).max(2000000).nullable().optional(),
  recentPlaytimeMinutes: z.number().int().min(0).max(2000000).nullable().optional(),
  iconUrl: z.string().trim().url().max(512).nullable().optional(),
  coverImage: z.string().trim().url().max(512).nullable().optional(),
  storeUrl: z.string().trim().url().max(512).nullable().optional(),
  ownershipType: z.enum(OWNERSHIP_TYPES).default('unknown'),
  installationStatus: z.enum(['installed', 'not_installed', 'unknown']).optional(),
  acquiredAt: z
    .string()
    .regex(/^\d{4}-\d{2}-\d{2}$/)
    .nullable()
    .optional(),
  metadata: z.record(z.unknown()).optional(),
});

export const genericImportSchema = z.object({
  platform: z.enum(['steam', 'epic']),
  items: z.array(genericImportItemSchema).min(1, 'At least one game is required.').max(2000),
});

export const resolveDuplicateSchema = z.object({
  sourceGameId: z.string().uuid(),
  targetGameId: z.string().uuid(),
  action: z.enum(['merge', 'dismiss']),
});
