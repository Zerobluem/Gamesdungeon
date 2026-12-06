import { z } from 'zod';

export const updateGameMetadataSchema = z.object({
  title: z.string().trim().min(1).max(255).optional(),
  description: z.string().trim().max(5000).nullable().optional(),
  coverImage: z
    .string()
    .trim()
    .max(512)
    .refine((v) => v === '' || /^https?:\/\//i.test(v), 'Cover image must be http/https URL')
    .nullable()
    .optional(),
  backgroundImage: z
    .string()
    .trim()
    .max(512)
    .refine((v) => v === '' || /^https?:\/\//i.test(v), 'Background image must be http/https URL')
    .nullable()
    .optional(),
  releaseDate: z.string().regex(/^\d{4}-\d{2}-\d{2}$/).nullable().optional(),
  developer: z.string().trim().max(255).nullable().optional(),
  publisher: z.string().trim().max(255).nullable().optional(),
  genres: z.array(z.string().trim().min(1).max(60)).max(12).optional(),
});
