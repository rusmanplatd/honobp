import { z } from 'zod';
import { RoleSchema, PermissionSchema } from '../utils/openapi';

export const roleSchema = RoleSchema.extend({
  permissions: z.array(z.string()).optional(),
  inheritsFrom: z.array(z.string()).optional(),
});

export const roleResponseSchema = z.object({
  role: roleSchema
});

export const rolesResponseSchema = z.object({
  roles: z.array(roleSchema)
});

export const permissionSchema = PermissionSchema;

// Create role validation schema
export const createRoleSchema = z.object({
  name: z.string().min(2).max(50),
  description: z.string().optional(),
  inheritsFrom: z.array(z.string()).optional(),
  permissions: z.array(z.string()).optional(),
});

// Update role validation schema
export const updateRoleSchema = z.object({
  name: z.string().min(2).max(50).optional(),
  description: z.string().optional().nullable(),
  permissions: z.array(z.string()).optional(),
  inheritsFrom: z.array(z.string()).optional(),
});

export const errorResponseSchema = z.object({
  error: z.string()
}); 