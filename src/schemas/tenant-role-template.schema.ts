import { z } from 'zod';

// Validation schemas
export const roleTemplateSchema = z.object({
  name: z.string().min(3).max(100),
  description: z.string().optional(),
  permissions: z.array(z.string()),
  isDefault: z.boolean().optional(),
  isInheritable: z.boolean().optional(),
});

// OpenAPI schemas
export const tenantRoleTemplateSchema = z.object({
  id: z.number(),
  name: z.string(),
  description: z.string().nullable(),
  permissions: z.array(z.string()),
  isDefault: z.boolean(),
  isInheritable: z.boolean(),
  createdAt: z.string().datetime(),
  updatedAt: z.string().datetime(),
});

export const roleTemplatesResponseSchema = z.object({
  success: z.boolean(),
  data: z.array(tenantRoleTemplateSchema),
});

export const roleTemplateResponseSchema = z.object({
  success: z.boolean(),
  data: tenantRoleTemplateSchema,
});

export const successResponseSchema = z.object({
  success: z.boolean(),
  message: z.string(),
}); 