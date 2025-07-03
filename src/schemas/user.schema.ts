import { z } from 'zod';
import { UserSchema, PaginationSchema } from '../utils/openapi';

// Define common schemas for OpenAPI documentation
export const userSchema = UserSchema;

export const userResponseSchema = z.object({
  user: userSchema
});

export const usersResponseSchema = z.object({
  users: z.array(userSchema),
  pagination: PaginationSchema.optional()
});

export const errorResponseSchema = z.object({
  error: z.string()
});

// Schema for user ID parameter
export const userIdParamSchema = z.object({
  id: z.string().length(26)
});

// Create user schema
export const createUserSchema = z.object({
  name: z.string().min(2).max(100),
  email: z.string().email(),
  password: z.string().min(8).max(100),
  roles: z.array(z.string()).optional(),
  tenantId: z.string().length(26).optional(),
});

// Bulk create users schema
export const bulkCreateUsersSchema = z.object({
  users: z.array(createUserSchema)
});

// Update user schema
export const updateUserSchema = z.object({
  name: z.string().min(2).max(100).optional(),
  email: z.string().email().optional(),
  password: z.string().min(8).max(100).optional(),
  roles: z.array(z.string()).optional(),
  tenantId: z.string().length(26).optional(),
  isActive: z.boolean().optional(),
});

// Additional schemas from routes
export const bulkUpdateUsersSchema = z.object({
  users: z.array(z.object({
    id: z.string().length(26),
    data: updateUserSchema.partial()
  }))
});

export const bulkDeleteUsersSchema = z.object({
  userIds: z.array(z.string().length(26))
});

export const assignRolesSchema = z.object({
  roleIds: z.array(z.string().length(26))
});

export const checkPermissionsSchema = z.object({
  permissions: z.array(z.string())
});

export const roleIdParamSchema = z.object({
  roleId: z.string().length(26)
});

export const successResponseSchema = z.object({
  success: z.boolean(),
  message: z.string().optional()
});

export const permissionCheckResponseSchema = z.object({
  success: z.boolean(),
  hasPermission: z.boolean(),
  missingPermissions: z.array(z.string()).optional()
}); 