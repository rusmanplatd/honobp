import { UserService } from '../services/user.service';
import { PermissionService } from '../services/permission.service';
import { z } from 'zod';
import { OpenAPIHono, createRoute } from '@hono/zod-openapi';
import { HTTPException } from 'hono/http-exception';
import type { Context } from 'hono';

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
export const profileRoutes = new OpenAPIHono()
  // Get user profile
  .openapi(
    createRoute({
      method: 'get',
      path: '/',
      tags: ['Profile'],
      summary: 'Get user profile',
      description: 'Get current user profile information',
      security: [{ bearerAuth: [] }],
      responses: {
        200: {
          description: 'User profile retrieved successfully',
          content: {
            'application/json': {
              schema: userProfileResponseSchema,
            },
          },
        },
        401: {
          description: 'Unauthorized',
          content: {
            'application/json': {
              schema: errorResponseSchema,
            },
          },
        },
      },
    }),
    async (c: Context) => {
      try {
        const user = c.get('user');
        const tenantId = c.get('tenantId');
        
        // Get user details
        const userDetails = await userService.getUserById(user.id);
        
        if (!userDetails) {
          throw new HTTPException(404, { message: 'User not found' });
        }
        
        // Get user roles
        const roles = await userService.getUserRoles(user.id);
        
        // Get user permissions
        const permissionObjects = await permissionService.getAllPermissionsForUser(user.id, tenantId);
        const permissions = permissionObjects.map(p => p.name);
        
        return c.json({
          success: true,
          data: {
            user: userDetails,
            roles,
            permissions,
          },
        });
      } catch (error) {
        if (error instanceof HTTPException) {
          throw error;
        }
        
        throw new HTTPException(500, { message: 'Failed to retrieve user profile' });
      }
    }
  )
  
  // Update user profile
  .openapi(
    createRoute({
      method: 'put',
      path: '/',
      tags: ['Profile'],
      summary: 'Update user profile',
      description: 'Update current user profile information',
      security: [{ bearerAuth: [] }],
      request: {
        body: {
          content: {
            'application/json': {
              schema: updateProfileSchema,
            },
          },
        },
      },
      responses: {
        200: {
          description: 'Profile updated successfully',
          content: {
            'application/json': {
              schema: userProfileResponseSchema,
            },
          },
        },
        400: {
          description: 'Invalid input',
          content: {
            'application/json': {
              schema: errorResponseSchema,
            },
          },
        },
        401: {
          description: 'Unauthorized',
          content: {
            'application/json': {
              schema: errorResponseSchema,
            },
          },
        },
      },
    }),
    async (c: Context) => {
      try {
        const user = c.get('user');
        const tenantId = c.get('tenantId');
        const { name, email, currentPassword, newPassword } = await c.req.json();
        
        // Update user profile
        const updatedUser = await userService.updateUser(user.id, {
          name,
          email,
          currentPassword,
          newPassword,
          tenantId,
        });
        
        // Get updated roles
        const roles = await userService.getUserRoles(user.id);
        
        // Get updated permissions
        const permissionObjects = await permissionService.getAllPermissionsForUser(user.id, tenantId);
        const permissions = permissionObjects.map(p => p.name);
        
        return c.json({
          success: true,
          data: {
            user: updatedUser,
            roles,
            permissions,
          },
        });
      } catch (error) {
        if (error instanceof HTTPException) {
          throw error;
        }
        
        throw new HTTPException(500, { message: 'Failed to update user profile' });
      }
    }
  );
