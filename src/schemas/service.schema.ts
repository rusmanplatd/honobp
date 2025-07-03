import { z } from 'zod';

// Validation schemas
export const serviceSchema = z.object({
  name: z.string().min(1).max(100),
  description: z.string().optional(),
  category: z.string().min(1).max(50),
  icon: z.string().optional(),
  color: z.string().optional(),
  status: z.enum(['active', 'inactive']).optional(),
  metadata: z.record(z.any()).optional(),
  order: z.number().int().min(0).optional(),
});

export const updateServiceSchema = serviceSchema.partial();

export const createServiceSchema = z.object({
  name: z.string().min(1).max(100),
  description: z.string().optional(),
  category: z.string().min(1).max(50),
  icon: z.string().max(100).optional(),
  color: z.string().max(20).optional(),
  status: z.enum(['active', 'inactive']).optional(),
  metadata: z.record(z.any()).optional(),
  order: z.number().int().optional(),
});

export const serviceIdParamSchema = z.object({
  id: z.string().length(26),
});

// Response schemas
export const serviceResponseSchema = z.object({
  success: z.boolean(),
  data: serviceSchema,
});

export const servicesResponseSchema = z.object({
  success: z.boolean(),
  data: z.array(serviceSchema),
});

export const categoriesResponseSchema = z.object({
  success: z.boolean(),
  data: z.array(z.string()),
});

export const errorResponseSchema = z.object({
  success: z.boolean().default(false),
  message: z.string(),
  errors: z.array(z.any()).optional(),
}); 