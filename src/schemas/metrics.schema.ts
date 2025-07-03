import { z } from 'zod';

// Schema definitions
export const cacheMetricsResponseSchema = z.object({
  success: z.boolean(),
  data: z.object({
    hits: z.number(),
    misses: z.number(),
    sets: z.number(),
    deletes: z.number(),
    flushes: z.number(),
    errors: z.number(),
    total: z.number(),
    hitRatio: z.number(),
  }).optional(),
  message: z.string().optional()
});

export const errorResponseSchema = z.object({
  success: z.boolean(),
  message: z.string()
}); 