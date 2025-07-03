import { z } from 'zod';
import { PermissionSchema, ErrorSchema, PaginationSchema } from '../utils/openapi';

// Validation schemas
export const createPermissionSchema = z.object({
  name: z.string().min(3).max(100),
  description: z.string().optional(),
});

export const updatePermissionSchema = z.object({
  name: z.string().min(3).max(100).optional(),
  description: z.string().optional().nullable(),
});

export const assignPermissionSchema = z.object({
  permissionId: z.string().length(26),
});

export const permissionIdParamSchema = z.object({
  id: z.string().length(26),
});

// OpenAPI schemas
export const permissionSchema = PermissionSchema;

export const permissionResponseSchema = z.object({
  permission: permissionSchema
});

export const permissionsResponseSchema = z.object({
  permissions: z.array(permissionSchema)
});

export const successResponseSchema = z.object({
  success: z.boolean(),
  message: z.string(),
});

export const errorResponseSchema = ErrorSchema; 