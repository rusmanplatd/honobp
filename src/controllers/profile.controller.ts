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
export const profileRoutes = new OpenAPIHono()
  // Get current user profile
  .openapi(
    createRoute({
      method: 'get',
      path: '/',
      tags: ['Profile'],
      summary: 'Get current user profile',
      description: 'Returns the profile of the authenticated user',
      security: [{ bearerAuth: [] }],
      responses: {
        200: {
          description: 'User profile',
          content: {
            'application/json': {
              schema: userProfileResponseSchema,
            },
          },
        },
        401: {
          description: 'Unauthorized',
        },
      },
    }),
    async (c) => {
      try {
        const user = c.get('user');
        const userId = user.id;
        
        // Get user roles
        const roles = await userService.getUserRoles(userId);
        
        // Get user permissions
        const permissions = await permissionService.getAllPermissionsForUser(userId, user.tenantId || undefined);
        
        return c.json({
          success: true,
          data: {
            user: {
              id: user.id,
              name: user.name,
              email: user.email,
              tenantId: user.tenantId,
              externalId: user.externalId,
              externalProvider: user.externalProvider,
              createdAt: user.createdAt,
              updatedAt: user.updatedAt,
            },
            roles,
            permissions: permissions.map(p => p.name),
          },
        });
      } catch (error) {
        console.error('Get profile error:', error);
        throw new HTTPException(500, { message: 'Failed to get profile' });
      }
    }
  )
  
  // Update current user profile
  .openapi(
    createRoute({
      method: 'put',
      path: '/',
      tags: ['Profile'],
      summary: 'Update current user profile',
      description: 'Updates the profile of the authenticated user',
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
          description: 'Profile updated',
          content: {
            'application/json': {
              schema: userProfileResponseSchema,
            },
          },
        },
        400: {
          description: 'Invalid input',
        },
        401: {
          description: 'Unauthorized',
        },
      },
    }),
    async (c) => {
      try {
        const user = c.get('user');
        const userId = user.id;
        const data = await c.req.json();
        
        // Validate request data
        const validationResult = updateProfileSchema.safeParse(data);
        if (!validationResult.success) {
          return c.json({ 
            success: false, 
            message: 'Invalid input', 
            errors: validationResult.error.errors 
          }, 400);
        }
        
        const validData = validationResult.data;
        
        // If updating password, verify current password
        if (validData.newPassword) {
          if (!validData.currentPassword) {
            return c.json({ 
              success: false, 
              message: 'Current password is required to set a new password' 
            }, 400);
          }
          
          // Verify current password
          const isValid = await userService.verifyPassword(user.email, validData.currentPassword, user.tenantId || undefined);
          
          if (!isValid) {
            return c.json({ success: false, message: 'Current password is incorrect' }, 400);
          }
        }
        
        // Update user
        const updateData: any = {};
        if (validData.name) updateData.name = validData.name;
        if (validData.email) updateData.email = validData.email;
        if (validData.newPassword) updateData.password = validData.newPassword;
        
        const updatedUser = await userService.updateUser(userId, updateData);
        
        if (!updatedUser) {
          return c.json({ success: false, message: 'Failed to update profile' }, 500);
        }
        
        // Get user roles
        const roles = await userService.getUserRoles(userId);
        
        // Get user permissions
        const permissions = await permissionService.getAllPermissionsForUser(userId, user.tenantId || undefined);
        
        return c.json({
          success: true,
          data: {
            user: {
              id: updatedUser.id,
              name: updatedUser.name,
              email: updatedUser.email,
              tenantId: updatedUser.tenantId,
              externalId: updatedUser.externalId,
              externalProvider: updatedUser.externalProvider,
              createdAt: updatedUser.createdAt,
              updatedAt: updatedUser.updatedAt,
            },
            roles,
            permissions: permissions.map(p => p.name),
          },
        });
      } catch (error) {
        console.error('Update profile error:', error);
        throw new HTTPException(500, { message: 'Failed to update profile' });
      }
    }
  )
  
  // Update profile with enhanced fields
  .openapi(
    createRoute({
      method: 'put',
      path: '/enhanced',
      tags: ['Profile'],
      summary: 'Update enhanced user profile',
      description: 'Updates the enhanced profile of the authenticated user with additional fields',
      security: [{ bearerAuth: [] }],
      request: {
        body: {
          content: {
            'application/json': {
              schema: z.object({
                name: z.string().min(3).max(255).optional(),
                avatarUrl: z.string().url().optional(),
                title: z.string().max(100).optional(),
                bio: z.string().optional(),
                phone: z.string().max(50).optional(),
                location: z.string().max(255).optional(),
                socialLinks: z.record(z.string().url()).optional(),
                skills: z.array(z.string()).optional(),
              }),
            },
          },
        },
      },
      responses: {
        200: {
          description: 'Profile updated',
          content: {
            'application/json': {
              schema: z.object({
                success: z.boolean(),
                data: z.object({
                  user: z.object({
                    id: z.number(),
                    name: z.string(),
                    email: z.string().email(),
                    tenantIds: z.array(z.number()),
                    primaryTenantId: z.number().nullable(),
                    avatarUrl: z.string().nullable(),
                    title: z.string().nullable(),
                    bio: z.string().nullable(),
                    phone: z.string().nullable(),
                    location: z.string().nullable(),
                    socialLinks: z.record(z.string()).nullable(),
                    skills: z.array(z.string()).nullable(),
                    createdAt: z.string().datetime(),
                    updatedAt: z.string().datetime(),
                  }),
                }),
              }),
            },
          },
        },
        400: {
          description: 'Invalid input',
        },
        401: {
          description: 'Unauthorized',
        },
      },
    }),
    async (c) => {
      try {
        const user = c.get('user');
        const userId = user.id;
        const data = await c.req.json();
        
        // Update user profile
        const updatedUser = await userService.updateUserProfile(userId, data);
        
        if (!updatedUser) {
          return c.json({ success: false, message: 'Failed to update profile' }, 500);
        }
        
        return c.json({
          success: true,
          data: {
            user: {
              id: updatedUser.id,
              name: updatedUser.name,
              email: updatedUser.email,
              tenantIds: updatedUser.tenantIds || [],
              primaryTenantId: updatedUser.primaryTenantId,
              avatarUrl: updatedUser.avatarUrl,
              title: updatedUser.title,
              bio: updatedUser.bio,
              phone: updatedUser.phone,
              location: updatedUser.location,
              socialLinks: updatedUser.socialLinks || {},
              skills: updatedUser.skills || [],
              createdAt: updatedUser.createdAt,
              updatedAt: updatedUser.updatedAt,
            }
          },
        });
      } catch (error) {
        console.error('Update profile error:', error);
        throw new HTTPException(500, { message: 'Failed to update profile' });
      }
    }
  )
  
  // Get user tenants with settings
  .openapi(
    createRoute({
      method: 'get',
      path: '/tenants',
      tags: ['Profile'],
      summary: 'Get user tenants with settings',
      description: 'Returns the tenants of the authenticated user with customized settings',
      security: [{ bearerAuth: [] }],
      responses: {
        200: {
          description: 'User tenants',
          content: {
            'application/json': {
              schema: z.object({
                success: z.boolean(),
                data: z.array(z.object({
                  id: z.number(),
                  name: z.string(),
                  domain: z.string(),
                  status: z.string(),
                  displayName: z.string(),
                  description: z.string().nullable(),
                  color: z.string().nullable(),
                  icon: z.string().nullable(),
                  order: z.number(),
                  isPrimary: z.boolean(),
                })),
              }),
            },
          },
        },
        401: {
          description: 'Unauthorized',
        },
      },
    }),
    async (c) => {
      try {
        const user = c.get('user');
        const userId = user.id;
        
        const tenants = await userService.getUserTenantsWithSettings(userId);
        
        return c.json({
          success: true,
          data: tenants,
        });
      } catch (error) {
        console.error('Get user tenants error:', error);
        throw new HTTPException(500, { message: 'Failed to get user tenants' });
      }
    }
  )
  
  // Update user tenant settings
  .openapi(
    createRoute({
      method: 'put',
      path: '/tenants/{tenantId}',
      tags: ['Profile'],
      summary: 'Update user tenant settings',
      description: 'Updates the tenant settings for the authenticated user',
      security: [{ bearerAuth: [] }],
      request: {
        params: z.object({
          tenantId: z.string().transform((val) => parseInt(val, 10)),
        }),
        body: {
          content: {
            'application/json': {
              schema: z.object({
                displayName: z.string().max(100).optional(),
                description: z.string().optional(),
                color: z.string().max(20).optional(),
                icon: z.string().max(100).optional(),
                order: z.number().optional(),
              }),
            },
          },
        },
      },
      responses: {
        200: {
          description: 'Tenant settings updated',
          content: {
            'application/json': {
              schema: z.object({
                success: z.boolean(),
                message: z.string(),
              }),
            },
          },
        },
        400: {
          description: 'Invalid input',
        },
        401: {
          description: 'Unauthorized',
        },
        403: {
          description: 'Forbidden',
        },
      },
    }),
    async (c) => {
      try {
        const user = c.get('user');
        const userId = user.id;
        const { tenantId } = c.req.valid('param');
        const data = await c.req.json();
        
        // Check if user has access to this tenant
        if (!user.tenantIds.includes(tenantId)) {
          return c.json({
            success: false,
            message: 'You do not have access to this tenant',
          }, 403);
        }
        
        // Update tenant settings
        const success = await userService.updateUserTenantSettings(userId, tenantId, data);
        
        if (!success) {
          return c.json({
            success: false,
            message: 'Failed to update tenant settings',
          }, 500);
        }
        
        return c.json({
          success: true,
          message: 'Tenant settings updated successfully',
        });
      } catch (error) {
        console.error('Update tenant settings error:', error);
        throw new HTTPException(500, { message: 'Failed to update tenant settings' });
      }
    }
  ); 