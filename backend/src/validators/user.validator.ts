import { z } from 'zod';
import { SUPPORTED_CURRENCIES } from '../config/constants.js';

export const updateProfileSchema = z.object({  username: z
    .string()
    .trim()
    .min(3)
    .max(30)
    .regex(/^[a-zA-Z0-9_-]+$/)
    .optional(),
  avatarUrl: z
    .string()
    .trim()
    .max(512)
    .refine(
      (val) => val === '' || /^https?:\/\//i.test(val),
      'Avatar URL must use http:// or https://'
    )
    .nullable()
    .optional(),
  preferredCurrency: z.enum(SUPPORTED_CURRENCIES).optional(),
  profileVisibility: z.enum(['private', 'public']).optional(),
});

export const changePasswordSchema = z.object({
  currentPassword: z.string().min(1, 'Current password is required.').max(128),
  newPassword: z.string().min(8, 'New password must be at least 8 characters.').max(128),
});
