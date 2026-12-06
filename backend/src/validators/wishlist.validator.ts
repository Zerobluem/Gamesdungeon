import { z } from 'zod';
import { SUPPORTED_CURRENCIES } from '../config/constants.js';

export const addWishlistSchema = z.object({
  gameId: z.string().uuid().optional(),
  title: z.string().trim().min(1).max(255).optional(),
  targetPrice: z.number().min(0).max(10000).nullable().optional(),
  currency: z.enum(SUPPORTED_CURRENCIES).default('USD'),
});

export const updateWishlistSchema = z.object({
  targetPrice: z.number().min(0).max(10000).nullable().optional(),
  currency: z.enum(SUPPORTED_CURRENCIES).optional(),
});
