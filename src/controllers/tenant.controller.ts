import type { Context } from 'hono';
import { TenantService } from '../services/tenant.service';
import { z } from 'zod';
import { zValidator } from '@hono/zod-validator';
import { OpenAPIHono, createRoute } from '@hono/zod-openapi';
import { UserService } from '../services/user.service';
import { logger } from '../utils/observability/logger';

const tenantService = new TenantService();
const userService = new UserService();

// Validation schemas
const createTenantSchema = z.object({
  name: z.string().min(3).max(255),
  domain: z.string().min(3).max(255),
  settings: z.string().optional(),
  status: z.enum(['active', 'inactive']).optional(),
  metadata: z.record(z.any()).optional(),
  branding: z.record(z.any()).optional(),
  usageQuota: z.number().optional(),
});

const updateTenantSchema = z.object({
  name: z.string().min(3).max(255).optional(),
  domain: z.string().min(3).max(255).optional(),
  settings: z.string().optional(),
  status: z.enum(['active', 'inactive']).optional(),
  metadata: z.record(z.any()).optional(),
  branding: z.record(z.any()).optional(),
  usageQuota: z.number().optional(),
});

// OpenAPI schemas
const tenantSchema = z.object({
  id: z.number(),
  name: z.string(),
  domain: z.string(),
  settings: z.string(),
  status: z.string(),
  metadata: z.record(z.any()),
  branding: z.record(z.any()),
  usageQuota: z.number().nullable(),
  usageCount: z.number(),
  lastActivityAt: z.string().datetime(),
  createdAt: z.string().datetime(),
  updatedAt: z.string().datetime(),
});

const tenantResponseSchema = z.object({
  success: z.boolean(),
  data: tenantSchema,
});

const tenantsResponseSchema = z.object({
  success: z.boolean(),
  data: z.array(tenantSchema),
});

const successResponseSchema = z.object({
  success: z.boolean(),
  message: z.string(),
});

// Routes
