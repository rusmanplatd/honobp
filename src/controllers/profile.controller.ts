import { UserService } from '../services/user.service';
import { PermissionService } from '../services/permission.service';
import { z } from 'zod';
import { OpenAPIHono, createRoute } from '@hono/zod-openapi';
import { HTTPException } from 'hono/http-exception';

const userService = new UserService();
const permissionService = new PermissionService();

// Validation schemas
const updateProfileSchema = z.object({
  name: z.string().min(3).max(255).optional(),
  email: z.string().email().optional(),
  currentPassword: z.string().min(6).optional(),
  newPassword: z.string().min(6).optional(),
});

// OpenAPI schemas
const userProfileSchema = z.object({
  id: z.number(),
  name: z.string(),
  email: z.string().email(),
  tenantId: z.number().nullable(),
  externalId: z.string().nullable(),
  externalProvider: z.string().nullable(),
  createdAt: z.string().datetime(),
  updatedAt: z.string().datetime(),
});

const userProfileResponseSchema = z.object({
  success: z.boolean(),
  data: z.object({
    user: userProfileSchema,
    roles: z.array(z.object({
      id: z.number(),
      name: z.string(),
      description: z.string().nullable(),
    })),
    permissions: z.array(z.string()),
  }),
});

const errorResponseSchema = z.object({
  success: z.boolean(),
  message: z.string(),
});

// Routes
