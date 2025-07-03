import { z } from 'zod';
import { TenantSchema } from '../utils/openapi';

export const tenantSchema = TenantSchema;

export const tenantResponseSchema = z.object({
  tenant: tenantSchema
});

export const tenantsResponseSchema = z.object({
  tenants: z.array(tenantSchema)
});

export const tenantHierarchyResponseSchema = z.object({
  tenant: tenantSchema,
  ancestors: z.array(tenantSchema),
  descendants: z.array(tenantSchema)
});

export const createTenantSchema = z.object({
  name: z.string().min(1, 'Name is required'),
  domain: z.string().min(1, 'Domain is required'),
  status: z.enum(['active', 'inactive']).default('active').optional(),
  settings: z.string().or(z.record(z.any())).optional(),
  metadata: z.record(z.any()).optional(),
  parentId: z.string().length(26).optional(),
  inheritSettings: z.boolean().default(true).optional(),
  branding: z.record(z.any()).optional(),
  usageQuota: z.number().optional(),
});

export const updateTenantSchema = z.object({
  name: z.string().optional(),
  domain: z.string().optional(),
  status: z.enum(['active', 'inactive', 'suspended']).optional(),
  settings: z.string().or(z.record(z.any())).optional(),
  metadata: z.record(z.any()).optional(),
  parentId: z.string().length(26).nullable().optional(),
  inheritSettings: z.boolean().optional(),
  branding: z.record(z.any()).optional(),
  usageQuota: z.number().optional(),
});

export const errorResponseSchema = z.object({
  error: z.string()
});

export const successResponseSchema = z.object({
  success: z.boolean()
}); 