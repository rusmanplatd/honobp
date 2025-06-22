import type { Context } from 'hono';
import { HTTPException } from 'hono/http-exception';
import { db } from '../db/index';
import { permissionGroups, permissionGroupMappings, permissions } from '../db/schema';
import { eq, and, inArray } from 'drizzle-orm';
import { z } from 'zod';
import { validateRequest } from '../utils/validator';
import { logger } from '../utils/observability';
import { OpenAPIHono, createRoute } from '@hono/zod-openapi';

// Get all permission groups
export async function getAllPermissionGroups(c: Context) {
  try {
    const tenantId = c.get('tenantId');
    
    const query = db.select().from(permissionGroups);
    
    if (tenantId) {
      query.where(
        and(
          eq(permissionGroups.tenantId, tenantId)
        )
      );
    }
    
    const groups = await query;
    
    return c.json(groups);
  } catch (error) {
    logger.error('Get all permission groups error:', {
      error: error instanceof Error ? error.message : 'Unknown error',
      stack: error instanceof Error ? error.stack : undefined
    });
    throw new HTTPException(500, { message: 'Failed to get permission groups' });
  }
}

// Get permission group by ID
export async function getPermissionGroupById(c: Context) {
  try {
    const groupId = Number(c.req.param('id'));
    
    if (isNaN(groupId)) {
      throw new HTTPException(400, { message: 'Invalid permission group ID' });
    }
    
    const tenantId = c.get('tenantId');
    
    const query = db
      .select()
      .from(permissionGroups)
      .where(eq(permissionGroups.id, groupId));
    
    if (tenantId) {
      query.where(eq(permissionGroups.tenantId, tenantId));
    }
    
    const group = await query.then(rows => rows[0]);
    
    if (!group) {
      throw new HTTPException(404, { message: 'Permission group not found' });
    }
    
    // Get permissions in this group
    const groupPermissions = await db
      .select({
        permission: permissions,
      })
      .from(permissionGroupMappings)
      .innerJoin(permissions, eq(permissionGroupMappings.permissionId, permissions.id))
      .where(eq(permissionGroupMappings.groupId, groupId));
    
    return c.json({
      ...group,
      permissions: groupPermissions.map(p => p.permission),
    });
  } catch (error) {
    if (error instanceof HTTPException) {
      throw error;
    }
    logger.error('Get permission group by ID error:', {
      error: error instanceof Error ? error.message : 'Unknown error',
      stack: error instanceof Error ? error.stack : undefined
    });
    throw new HTTPException(500, { message: 'Failed to get permission group' });
  }
}

// Create permission group schema
const createPermissionGroupSchema = z.object({
  name: z.string().min(2).max(100),
  description: z.string().optional(),
  permissions: z.array(z.string()).optional(),
});

// Create permission group
export async function createPermissionGroup(c: Context) {
  try {
    const { success, data, error } = await validateRequest(c, createPermissionGroupSchema);
    
    if (!success || !data) {
      return c.json({ error }, 400);
    }
    
    const tenantId = c.get('tenantId');
    
    // Check if group name is already taken
    const existingGroup = await db
      .select()
      .from(permissionGroups)
      .where(
        and(
          eq(permissionGroups.name, data.name),
          tenantId ? eq(permissionGroups.tenantId, tenantId) : undefined
        )
      )
      .limit(1);
    
    if (existingGroup.length > 0) {
      throw new HTTPException(400, { message: 'Permission group name already exists' });
    }
    
    // Create group
    const newGroup = await db
      .insert(permissionGroups)
      .values({
        name: data.name,
        description: data.description,
        tenantId: tenantId || null,
      })
      .returning()
      .then(rows => rows[0]);
    
    if (!newGroup) {
      throw new HTTPException(500, { message: 'Failed to create permission group' });
    }
    
    // Add permissions to group if provided
    if (data.permissions && data.permissions.length > 0) {
      // Get permission IDs
      const permissionsList = await db
        .select()
        .from(permissions)
        .where(inArray(permissions.name, data.permissions));
      
      // Add permissions to group
      if (permissionsList.length > 0) {
        await Promise.all(
          permissionsList.map(permission =>
            db
              .insert(permissionGroupMappings)
              .values({
                groupId: newGroup.id,
                permissionId: permission.id,
              })
          )
        );
      }
    }
    
    // Get the created group with permissions
    const groupWithPermissions = await getPermissionGroupWithPermissions(newGroup.id);
    
    return c.json({
      message: 'Permission group created successfully',
      group: groupWithPermissions
    }, 201);
  } catch (error) {
    if (error instanceof HTTPException) {
      throw error;
    }
    logger.error('Create permission group error:', {
      error: error instanceof Error ? error.message : 'Unknown error',
      stack: error instanceof Error ? error.stack : undefined
    });
    throw new HTTPException(500, { message: 'Failed to create permission group' });
  }
}

// Update permission group schema
const updatePermissionGroupSchema = z.object({
  name: z.string().min(2).max(100).optional(),
  description: z.string().optional().nullable(),
  permissions: z.array(z.string()).optional(),
});

// Update permission group
export async function updatePermissionGroup(c: Context) {
  try {
    const groupId = Number(c.req.param('id'));
    
    if (isNaN(groupId)) {
      throw new HTTPException(400, { message: 'Invalid permission group ID' });
    }
    
    const { success, data, error } = await validateRequest(c, updatePermissionGroupSchema);
    
    if (!success || !data) {
      return c.json({ error }, 400);
    }
    
    const tenantId = c.get('tenantId');
    
    // Check if group exists
    const existingGroup = await db
      .select()
      .from(permissionGroups)
      .where(
        and(
          eq(permissionGroups.id, groupId),
          tenantId ? eq(permissionGroups.tenantId, tenantId) : undefined
        )
      )
      .limit(1)
      .then(rows => rows[0]);
    
    if (!existingGroup) {
      throw new HTTPException(404, { message: 'Permission group not found' });
    }
    
    if (data.name) {
      // Check if name is already taken by another group
      const nameExists = await db
        .select()
        .from(permissionGroups)
        .where(
          and(
            eq(permissionGroups.name, data.name),
            tenantId ? eq(permissionGroups.tenantId, tenantId) : undefined,
            eq(permissionGroups.id, groupId).not()
          )
        )
        .limit(1);
      
      if (nameExists.length > 0) {
        throw new HTTPException(400, { message: 'Permission group name already exists' });
      }
    }
    
    // Update group
    const updateData: any = {};
    if (data.name !== undefined) updateData.name = data.name;
    if (data.description !== undefined) updateData.description = data.description;
    
    const updatedGroup = await db
      .update(permissionGroups)
      .set({
        ...updateData,
        updatedAt: new Date(),
      })
      .where(eq(permissionGroups.id, groupId))
      .returning()
      .then(rows => rows[0]);
    
    if (!updatedGroup) {
      throw new HTTPException(500, { message: 'Failed to update permission group' });
    }
    
    // Update permissions if provided
    if (data.permissions !== undefined) {
      // Remove all existing permissions
      await db
        .delete(permissionGroupMappings)
        .where(eq(permissionGroupMappings.groupId, groupId));
      
      // Add new permissions
      if (data.permissions.length > 0) {
        // Get permission IDs
        const permissionsList = await db
          .select()
          .from(permissions)
          .where(inArray(permissions.name, data.permissions));
        
        // Add permissions to group
        if (permissionsList.length > 0) {
          await Promise.all(
            permissionsList.map(permission =>
              db
                .insert(permissionGroupMappings)
                .values({
                  groupId,
                  permissionId: permission.id,
                })
            )
          );
        }
      }
    }
    
    // Get the updated group with permissions
    const groupWithPermissions = await getPermissionGroupWithPermissions(groupId);
    
    return c.json({
      message: 'Permission group updated successfully',
      group: groupWithPermissions
    });
  } catch (error) {
    if (error instanceof HTTPException) {
      throw error;
    }
    logger.error('Update permission group error:', {
      error: error instanceof Error ? error.message : 'Unknown error',
      stack: error instanceof Error ? error.stack : undefined
    });
    throw new HTTPException(500, { message: 'Failed to update permission group' });
  }
}

// Delete permission group
export async function deletePermissionGroup(c: Context) {
  try {
    const groupId = Number(c.req.param('id'));
    
    if (isNaN(groupId)) {
      throw new HTTPException(400, { message: 'Invalid permission group ID' });
    }
    
    const tenantId = c.get('tenantId');
    
    // Check if group exists
    const existingGroup = await db
      .select()
      .from(permissionGroups)
      .where(
        and(
          eq(permissionGroups.id, groupId),
          tenantId ? eq(permissionGroups.tenantId, tenantId) : undefined
        )
      )
      .limit(1)
      .then(rows => rows[0]);
    
    if (!existingGroup) {
      throw new HTTPException(404, { message: 'Permission group not found' });
    }
    
    // Delete group
    await db
      .delete(permissionGroups)
      .where(eq(permissionGroups.id, groupId));
    
    return c.json({
      message: 'Permission group deleted successfully'
    });
  } catch (error) {
    if (error instanceof HTTPException) {
      throw error;
    }
    logger.error('Delete permission group error:', {
      error: error instanceof Error ? error.message : 'Unknown error',
      stack: error instanceof Error ? error.stack : undefined
    });
    throw new HTTPException(500, { message: 'Failed to delete permission group' });
  }
}

// Helper function to get permission group with permissions
async function getPermissionGroupWithPermissions(groupId: number) {
  const group = await db
    .select()
    .from(permissionGroups)
    .where(eq(permissionGroups.id, groupId))
    .limit(1)
    .then(rows => rows[0]);
  
  if (!group) {
    return null;
  }
  
  // Get permissions in this group
  const groupPermissions = await db
    .select({
      permission: permissions,
    })
    .from(permissionGroupMappings)
    .innerJoin(permissions, eq(permissionGroupMappings.permissionId, permissions.id))
    .where(eq(permissionGroupMappings.groupId, groupId));
  
  return {
    ...group,
    permissions: groupPermissions.map(p => p.permission),
  };
}

// Create OpenAPIHono instance for permission group routes
export const permissionGroupRoutes = new OpenAPIHono()
  .openapi(
    createRoute({
      method: 'get',
      path: '/',
      tags: ['Permission Groups'],
      summary: 'Get all permission groups',
      description: 'Returns a list of all permission groups',
      security: [{ bearerAuth: [] }],
      responses: {
        200: {
          description: 'List of permission groups',
          content: {
            'application/json': {
              schema: z.array(
                z.object({
                  id: z.number(),
                  name: z.string(),
                  description: z.string().nullable(),
                  tenantId: z.number().nullable(),
                  createdAt: z.string().datetime(),
                  updatedAt: z.string().datetime().nullable(),
                })
              ),
            },
          },
        },
        500: {
          description: 'Server error',
          content: {
            'application/json': {
              schema: z.object({
                message: z.string(),
              }),
            },
          },
        },
      },
    }),
    getAllPermissionGroups
  )
  .openapi(
    createRoute({
      method: 'get',
      path: '/{id}',
      tags: ['Permission Groups'],
      summary: 'Get permission group by ID',
      description: 'Returns a single permission group by ID',
      security: [{ bearerAuth: [] }],
      request: {
        params: z.object({
          id: z.string().transform((val) => parseInt(val, 10)),
        }),
      },
      responses: {
        200: {
          description: 'Permission group details',
          content: {
            'application/json': {
              schema: z.object({
                id: z.number(),
                name: z.string(),
                description: z.string().nullable(),
                tenantId: z.number().nullable(),
                createdAt: z.string().datetime(),
                updatedAt: z.string().datetime().nullable(),
                permissions: z.array(
                  z.object({
                    id: z.number(),
                    name: z.string(),
                    description: z.string().nullable(),
                    createdAt: z.string().datetime(),
                    updatedAt: z.string().datetime().nullable(),
                  })
                ),
              }),
            },
          },
        },
        400: {
          description: 'Invalid input',
          content: {
            'application/json': {
              schema: z.object({
                message: z.string(),
              }),
            },
          },
        },
        404: {
          description: 'Permission group not found',
          content: {
            'application/json': {
              schema: z.object({
                message: z.string(),
              }),
            },
          },
        },
        500: {
          description: 'Server error',
          content: {
            'application/json': {
              schema: z.object({
                message: z.string(),
              }),
            },
          },
        },
      },
    }),
    getPermissionGroupById
  )
  .openapi(
    createRoute({
      method: 'post',
      path: '/',
      tags: ['Permission Groups'],
      summary: 'Create permission group',
      description: 'Creates a new permission group',
      security: [{ bearerAuth: [] }],
      request: {
        body: {
          content: {
            'application/json': {
              schema: createPermissionGroupSchema,
            },
          },
        },
      },
      responses: {
        201: {
          description: 'Permission group created',
          content: {
            'application/json': {
              schema: z.object({
                message: z.string(),
                group: z.object({
                  id: z.number(),
                  name: z.string(),
                  description: z.string().nullable(),
                  tenantId: z.number().nullable(),
                  createdAt: z.string().datetime(),
                  updatedAt: z.string().datetime().nullable(),
                  permissions: z.array(
                    z.object({
                      id: z.number(),
                      name: z.string(),
                      description: z.string().nullable(),
                    })
                  ),
                }),
              }),
            },
          },
        },
        400: {
          description: 'Invalid input',
          content: {
            'application/json': {
              schema: z.object({
                message: z.string(),
              }),
            },
          },
        },
        500: {
          description: 'Server error',
          content: {
            'application/json': {
              schema: z.object({
                message: z.string(),
              }),
            },
          },
        },
      },
    }),
    createPermissionGroup
  )
  .openapi(
    createRoute({
      method: 'put',
      path: '/{id}',
      tags: ['Permission Groups'],
      summary: 'Update permission group',
      description: 'Updates an existing permission group',
      security: [{ bearerAuth: [] }],
      request: {
        params: z.object({
          id: z.string().transform((val) => parseInt(val, 10)),
        }),
        body: {
          content: {
            'application/json': {
              schema: updatePermissionGroupSchema,
            },
          },
        },
      },
      responses: {
        200: {
          description: 'Permission group updated',
          content: {
            'application/json': {
              schema: z.object({
                message: z.string(),
                group: z.object({
                  id: z.number(),
                  name: z.string(),
                  description: z.string().nullable(),
                  tenantId: z.number().nullable(),
                  createdAt: z.string().datetime(),
                  updatedAt: z.string().datetime().nullable(),
                  permissions: z.array(
                    z.object({
                      id: z.number(),
                      name: z.string(),
                      description: z.string().nullable(),
                    })
                  ),
                }),
              }),
            },
          },
        },
        400: {
          description: 'Invalid input',
          content: {
            'application/json': {
              schema: z.object({
                message: z.string(),
              }),
            },
          },
        },
        404: {
          description: 'Permission group not found',
          content: {
            'application/json': {
              schema: z.object({
                message: z.string(),
              }),
            },
          },
        },
        500: {
          description: 'Server error',
          content: {
            'application/json': {
              schema: z.object({
                message: z.string(),
              }),
            },
          },
        },
      },
    }),
    updatePermissionGroup
  )
  .openapi(
    createRoute({
      method: 'delete',
      path: '/{id}',
      tags: ['Permission Groups'],
      summary: 'Delete permission group',
      description: 'Deletes an existing permission group',
      security: [{ bearerAuth: [] }],
      request: {
        params: z.object({
          id: z.string().transform((val) => parseInt(val, 10)),
        }),
      },
      responses: {
        200: {
          description: 'Permission group deleted',
          content: {
            'application/json': {
              schema: z.object({
                message: z.string(),
              }),
            },
          },
        },
        400: {
          description: 'Invalid input',
          content: {
            'application/json': {
              schema: z.object({
                message: z.string(),
              }),
            },
          },
        },
        404: {
          description: 'Permission group not found',
          content: {
            'application/json': {
              schema: z.object({
                message: z.string(),
              }),
            },
          },
        },
        500: {
          description: 'Server error',
          content: {
            'application/json': {
              schema: z.object({
                message: z.string(),
              }),
            },
          },
        },
      },
    }),
    deletePermissionGroup
  );