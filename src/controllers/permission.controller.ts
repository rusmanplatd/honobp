import { Context } from 'hono';
import { PermissionService } from '../services/permission.service';
import { z } from 'zod';
import { zValidator } from '@hono/zod-validator';
import { OpenAPIHono, createRoute } from '@hono/zod-openapi';
import { HTTPException } from 'hono/http-exception';
import { db } from '../db';
import { permissions } from '../db/schema';
import { eq, and } from 'drizzle-orm';
import { validateRequest } from '../utils/validator';
import { logger } from '../utils/observability';

const permissionService = new PermissionService();

// Validation schemas
const createPermissionSchema = z.object({
  name: z.string().min(3).max(100),
  description: z.string().optional(),
});

const updatePermissionSchema = z.object({
  name: z.string().min(3).max(100).optional(),
  description: z.string().optional().nullable(),
});

const assignPermissionSchema = z.object({
  permissionId: z.number().int().positive(),
});

// OpenAPI schemas
const permissionSchema = z.object({
  id: z.number(),
  name: z.string(),
  description: z.string().nullable(),
  createdAt: z.string().datetime(),
  updatedAt: z.string().datetime(),
});

const permissionResponseSchema = z.object({
  success: z.boolean(),
  data: permissionSchema,
});

const permissionsResponseSchema = z.object({
  success: z.boolean(),
  data: z.array(permissionSchema),
});

const successResponseSchema = z.object({
  success: z.boolean(),
  message: z.string(),
});

// Routes
export const permissionRoutes = new OpenAPIHono()
  // Get all permissions
  .openapi(
    createRoute({
      method: 'get',
      path: '/',
      tags: ['Permissions'],
      summary: 'Get all permissions',
      description: 'Returns a list of all permissions',
      security: [{ bearerAuth: [] }],
      responses: {
        200: {
          description: 'List of permissions',
          content: {
            'application/json': {
              schema: permissionsResponseSchema,
            },
          },
        },
        401: {
          description: 'Unauthorized',
        },
      },
    }),
    async (c) => {
      const permissions = await permissionService.getAllPermissions();
      return c.json({ success: true, data: permissions });
    }
  )
  
  // Get permission by ID
  .openapi(
    createRoute({
      method: 'get',
      path: '/{id}',
      tags: ['Permissions'],
      summary: 'Get permission by ID',
      description: 'Returns a single permission by ID',
      security: [{ bearerAuth: [] }],
      request: {
        params: z.object({
          id: z.string().transform((val) => parseInt(val)),
        }),
      },
      responses: {
        200: {
          description: 'Permission details',
          content: {
            'application/json': {
              schema: permissionResponseSchema,
            },
          },
        },
        404: {
          description: 'Permission not found',
        },
        401: {
          description: 'Unauthorized',
        },
      },
    }),
    async (c) => {
      const { id } = c.req.valid('param');
      const permission = await permissionService.getPermissionById(id);
      
      if (!permission) {
        return c.json({ success: false, message: 'Permission not found' }, 404);
      }
      
      return c.json({ success: true, data: permission });
    }
  )
  
  // Create new permission
  .openapi(
    createRoute({
      method: 'post',
      path: '/',
      tags: ['Permissions'],
      summary: 'Create new permission',
      description: 'Creates a new permission',
      security: [{ bearerAuth: [] }],
      request: {
        body: {
          content: {
            'application/json': {
              schema: createPermissionSchema,
            },
          },
        },
      },
      responses: {
        201: {
          description: 'Permission created',
          content: {
            'application/json': {
              schema: permissionResponseSchema,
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
    zValidator('json', createPermissionSchema),
    async (c) => {
      const { name, description } = c.req.valid('json');
      
      const existingPermission = await permissionService.getPermissionByName(name);
      if (existingPermission) {
        return c.json({ success: false, message: 'Permission with this name already exists' }, 400);
      }
      
      const permission = await permissionService.createPermission(name, description);
      return c.json({ success: true, data: permission }, 201);
    }
  )
  
  // Update permission
  .openapi(
    createRoute({
      method: 'put',
      path: '/{id}',
      tags: ['Permissions'],
      summary: 'Update permission',
      description: 'Updates an existing permission',
      security: [{ bearerAuth: [] }],
      request: {
        params: z.object({
          id: z.string().transform((val) => parseInt(val)),
        }),
        body: {
          content: {
            'application/json': {
              schema: updatePermissionSchema,
            },
          },
        },
      },
      responses: {
        200: {
          description: 'Permission updated',
          content: {
            'application/json': {
              schema: permissionResponseSchema,
            },
          },
        },
        400: {
          description: 'Invalid input',
        },
        404: {
          description: 'Permission not found',
        },
        401: {
          description: 'Unauthorized',
        },
      },
    }),
    zValidator('json', updatePermissionSchema),
    async (c) => {
      const { id } = c.req.valid('param');
      const data = c.req.valid('json');
      
      const existingPermission = await permissionService.getPermissionById(id);
      if (!existingPermission) {
        return c.json({ success: false, message: 'Permission not found' }, 404);
      }
      
      if (data.name) {
        const nameExists = await permissionService.getPermissionByName(data.name);
        if (nameExists && nameExists.id !== id) {
          return c.json({ success: false, message: 'Permission with this name already exists' }, 400);
        }
      }
      
      const permission = await permissionService.updatePermission(id, data);
      return c.json({ success: true, data: permission });
    }
  )
  
  // Delete permission
  .openapi(
    createRoute({
      method: 'delete',
      path: '/{id}',
      tags: ['Permissions'],
      summary: 'Delete permission',
      description: 'Deletes an existing permission',
      security: [{ bearerAuth: [] }],
      request: {
        params: z.object({
          id: z.string().transform((val) => parseInt(val)),
        }),
      },
      responses: {
        200: {
          description: 'Permission deleted',
          content: {
            'application/json': {
              schema: successResponseSchema,
            },
          },
        },
        404: {
          description: 'Permission not found',
        },
        401: {
          description: 'Unauthorized',
        },
      },
    }),
    async (c) => {
      const { id } = c.req.valid('param');
      
      const existingPermission = await permissionService.getPermissionById(id);
      if (!existingPermission) {
        return c.json({ success: false, message: 'Permission not found' }, 404);
      }
      
      await permissionService.deletePermission(id);
      return c.json({ success: true, message: 'Permission deleted successfully' });
    }
  )
  
  // Assign permission to role
  .openapi(
    createRoute({
      method: 'post',
      path: '/roles/{roleId}/assign',
      tags: ['Permissions'],
      summary: 'Assign permission to role',
      description: 'Assigns a permission to a role',
      security: [{ bearerAuth: [] }],
      request: {
        params: z.object({
          roleId: z.string().transform((val) => parseInt(val)),
        }),
        body: {
          content: {
            'application/json': {
              schema: assignPermissionSchema,
            },
          },
        },
      },
      responses: {
        200: {
          description: 'Permission assigned to role',
          content: {
            'application/json': {
              schema: successResponseSchema,
            },
          },
        },
        400: {
          description: 'Invalid input',
        },
        404: {
          description: 'Role or permission not found',
        },
        401: {
          description: 'Unauthorized',
        },
      },
    }),
    zValidator('json', assignPermissionSchema),
    async (c) => {
      const { roleId } = c.req.valid('param');
      const { permissionId } = c.req.valid('json');
      
      const result = await permissionService.assignPermissionToRole(roleId, permissionId);
      if (!result) {
        return c.json({ success: false, message: 'Failed to assign permission to role' }, 400);
      }
      
      return c.json({ success: true, message: 'Permission assigned to role successfully' });
    }
  )
  
  // Remove permission from role
  .openapi(
    createRoute({
      method: 'delete',
      path: '/roles/{roleId}/permissions/{permissionId}',
      tags: ['Permissions'],
      summary: 'Remove permission from role',
      description: 'Removes a permission from a role',
      security: [{ bearerAuth: [] }],
      request: {
        params: z.object({
          roleId: z.string().transform((val) => parseInt(val)),
          permissionId: z.string().transform((val) => parseInt(val)),
        }),
      },
      responses: {
        200: {
          description: 'Permission removed from role',
          content: {
            'application/json': {
              schema: successResponseSchema,
            },
          },
        },
        404: {
          description: 'Role-permission association not found',
        },
        401: {
          description: 'Unauthorized',
        },
      },
    }),
    async (c) => {
      const { roleId, permissionId } = c.req.valid('param');
      
      const result = await permissionService.removePermissionFromRole(roleId, permissionId);
      if (!result) {
        return c.json({ success: false, message: 'Role-permission association not found' }, 404);
      }
      
      return c.json({ success: true, message: 'Permission removed from role successfully' });
    }
  )
  
  // Assign permission to user (direct)
  .openapi(
    createRoute({
      method: 'post',
      path: '/users/{userId}/assign',
      tags: ['Permissions'],
      summary: 'Assign permission to user',
      description: 'Assigns a permission directly to a user',
      security: [{ bearerAuth: [] }],
      request: {
        params: z.object({
          userId: z.string().transform((val) => parseInt(val)),
        }),
        body: {
          content: {
            'application/json': {
              schema: assignPermissionSchema,
            },
          },
        },
      },
      responses: {
        200: {
          description: 'Permission assigned to user',
          content: {
            'application/json': {
              schema: successResponseSchema,
            },
          },
        },
        400: {
          description: 'Invalid input',
        },
        404: {
          description: 'User or permission not found',
        },
        401: {
          description: 'Unauthorized',
        },
      },
    }),
    zValidator('json', assignPermissionSchema),
    async (c) => {
      const { userId } = c.req.valid('param');
      const { permissionId } = c.req.valid('json');
      
      const result = await permissionService.assignPermissionToUser(userId, permissionId);
      if (!result) {
        return c.json({ success: false, message: 'Failed to assign permission to user' }, 400);
      }
      
      return c.json({ success: true, message: 'Permission assigned to user successfully' });
    }
  )
  
  // Remove permission from user
  .openapi(
    createRoute({
      method: 'delete',
      path: '/users/{userId}/permissions/{permissionId}',
      tags: ['Permissions'],
      summary: 'Remove permission from user',
      description: 'Removes a direct permission from a user',
      security: [{ bearerAuth: [] }],
      request: {
        params: z.object({
          userId: z.string().transform((val) => parseInt(val)),
          permissionId: z.string().transform((val) => parseInt(val)),
        }),
      },
      responses: {
        200: {
          description: 'Permission removed from user',
          content: {
            'application/json': {
              schema: successResponseSchema,
            },
          },
        },
        404: {
          description: 'User-permission association not found',
        },
        401: {
          description: 'Unauthorized',
        },
      },
    }),
    async (c) => {
      const { userId, permissionId } = c.req.valid('param');
      
      const result = await permissionService.removePermissionFromUser(userId, permissionId);
      if (!result) {
        return c.json({ success: false, message: 'User-permission association not found' }, 404);
      }
      
      return c.json({ success: true, message: 'Permission removed from user successfully' });
    }
  )
  
  // Get user direct permissions
  .openapi(
    createRoute({
      method: 'get',
      path: '/users/{userId}/direct',
      tags: ['Permissions'],
      summary: 'Get user direct permissions',
      description: 'Returns all direct permissions assigned to a user',
      security: [{ bearerAuth: [] }],
      request: {
        params: z.object({
          userId: z.string().transform((val) => parseInt(val)),
        }),
      },
      responses: {
        200: {
          description: 'List of user direct permissions',
          content: {
            'application/json': {
              schema: permissionsResponseSchema,
            },
          },
        },
        401: {
          description: 'Unauthorized',
        },
      },
    }),
    async (c) => {
      const { userId } = c.req.valid('param');
      const permissions = await permissionService.getUserDirectPermissions(userId);
      return c.json({ success: true, data: permissions });
    }
  )
  
  // Get all user permissions (from roles and direct)
  .openapi(
    createRoute({
      method: 'get',
      path: '/users/{userId}/all',
      tags: ['Permissions'],
      summary: 'Get all user permissions',
      description: 'Returns all permissions a user has (from roles and direct assignments)',
      security: [{ bearerAuth: [] }],
      request: {
        params: z.object({
          userId: z.string().transform((val) => parseInt(val)),
        }),
      },
      responses: {
        200: {
          description: 'List of all user permissions',
          content: {
            'application/json': {
              schema: z.object({
                success: z.boolean(),
                data: z.array(z.string()),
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
      const { userId } = c.req.valid('param');
      const permissions = await permissionService.getAllUserPermissions(userId);
      return c.json({ success: true, data: permissions });
    }
  );

// Get all permissions
export async function getAllPermissions(c: Context) {
  try {
    const permissionsList = await db.select().from(permissions);
    return c.json(permissionsList);
  } catch (error) {
    logger.error('Get all permissions error:', {
      error: error instanceof Error ? error.message : 'Unknown error',
      stack: error instanceof Error ? error.stack : undefined
    });
    throw new HTTPException(500, { message: 'Failed to get permissions' });
  }
}

// Get permission by ID
export async function getPermissionById(c: Context) {
  try {
    const permissionId = Number(c.req.param('id'));
    
    if (isNaN(permissionId)) {
      throw new HTTPException(400, { message: 'Invalid permission ID' });
    }
    
    const permission = await db
      .select()
      .from(permissions)
      .where(eq(permissions.id, permissionId))
      .then(rows => rows[0]);
    
    if (!permission) {
      throw new HTTPException(404, { message: 'Permission not found' });
    }
    
    return c.json(permission);
  } catch (error) {
    if (error instanceof HTTPException) {
      throw error;
    }
    logger.error('Get permission by ID error:', {
      error: error instanceof Error ? error.message : 'Unknown error',
      stack: error instanceof Error ? error.stack : undefined
    });
    throw new HTTPException(500, { message: 'Failed to get permission' });
  }
}

// Create permission
export async function createPermission(c: Context) {
  try {
    const data = await c.req.json();
    
    if (!data.name) {
      throw new HTTPException(400, { message: 'Permission name is required' });
    }
    
    // Check if permission name is already taken
    const existingPermission = await db
      .select()
      .from(permissions)
      .where(eq(permissions.name, data.name))
      .limit(1);
    
    if (existingPermission.length > 0) {
      throw new HTTPException(400, { message: 'Permission name already exists' });
    }
    
    // Create permission
    const newPermission = await db
      .insert(permissions)
      .values({
        name: data.name,
        description: data.description || null,
      })
      .returning()
      .then(rows => rows[0]);
    
    return c.json({
      message: 'Permission created successfully',
      permission: newPermission
    }, 201);
  } catch (error) {
    if (error instanceof HTTPException) {
      throw error;
    }
    logger.error('Create permission error:', {
      error: error instanceof Error ? error.message : 'Unknown error',
      stack: error instanceof Error ? error.stack : undefined
    });
    throw new HTTPException(500, { message: 'Failed to create permission' });
  }
}

// Update permission
export async function updatePermission(c: Context) {
  try {
    const permissionId = Number(c.req.param('id'));
    
    if (isNaN(permissionId)) {
      throw new HTTPException(400, { message: 'Invalid permission ID' });
    }
    
    const data = await c.req.json();
    
    // Check if permission exists
    const existingPermission = await db
      .select()
      .from(permissions)
      .where(eq(permissions.id, permissionId))
      .limit(1)
      .then(rows => rows[0]);
    
    if (!existingPermission) {
      throw new HTTPException(404, { message: 'Permission not found' });
    }
    
    if (data.name) {
      // Check if name is already taken by another permission
      const nameExists = await db
        .select()
        .from(permissions)
        .where(eq(permissions.name, data.name))
        .limit(1);
      
      if (nameExists.length > 0 && nameExists[0].id !== permissionId) {
        throw new HTTPException(400, { message: 'Permission name already exists' });
      }
    }
    
    // Update permission
    const updateData: any = {};
    if (data.name !== undefined) updateData.name = data.name;
    if (data.description !== undefined) updateData.description = data.description;
    
    const updatedPermission = await db
      .update(permissions)
      .set(updateData)
      .where(eq(permissions.id, permissionId))
      .returning()
      .then(rows => rows[0]);
    
    return c.json({
      message: 'Permission updated successfully',
      permission: updatedPermission
    });
  } catch (error) {
    if (error instanceof HTTPException) {
      throw error;
    }
    logger.error('Update permission error:', {
      error: error instanceof Error ? error.message : 'Unknown error',
      stack: error instanceof Error ? error.stack : undefined
    });
    throw new HTTPException(500, { message: 'Failed to update permission' });
  }
}

// Delete permission
export async function deletePermission(c: Context) {
  try {
    const permissionId = Number(c.req.param('id'));
    
    if (isNaN(permissionId)) {
      throw new HTTPException(400, { message: 'Invalid permission ID' });
    }
    
    // Check if permission exists
    const existingPermission = await db
      .select()
      .from(permissions)
      .where(eq(permissions.id, permissionId))
      .limit(1)
      .then(rows => rows[0]);
    
    if (!existingPermission) {
      throw new HTTPException(404, { message: 'Permission not found' });
    }
    
    // Delete permission
    await db
      .delete(permissions)
      .where(eq(permissions.id, permissionId));
    
    return c.json({
      message: 'Permission deleted successfully'
    });
  } catch (error) {
    if (error instanceof HTTPException) {
      throw error;
    }
    logger.error('Delete permission error:', {
      error: error instanceof Error ? error.message : 'Unknown error',
      stack: error instanceof Error ? error.stack : undefined
    });
    throw new HTTPException(500, { message: 'Failed to delete permission' });
  }
} 