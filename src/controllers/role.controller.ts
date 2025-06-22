import type { Context } from 'hono';
import { HTTPException } from 'hono/http-exception';
import { db } from '../db/index';
import { roles, permissions, rolePermissions } from '../db/schema';
import { eq, and, ne } from 'drizzle-orm';
import * as roleService from '../services/role.service';
import { z } from 'zod';
import { validateRequest } from '../utils/validator';
import { logger } from '../utils/observability';
import * as roleHierarchy from '../utils/roleHierarchy';
import { OpenAPIHono, createRoute } from '@hono/zod-openapi';

// Define schemas for OpenAPI
const roleSchema = z.object({
  id: z.number(),
  name: z.string(),
  description: z.string().nullable().optional(),
  createdAt: z.string().datetime().optional(),
  updatedAt: z.string().datetime().optional(),
  permissions: z.array(z.string()).optional(),
  inheritsFrom: z.array(z.string()).optional(),
});

const permissionSchema = z.object({
  id: z.number(),
  name: z.string(),
  description: z.string().nullable().optional(),
  createdAt: z.string().datetime().optional(),
  updatedAt: z.string().datetime().optional(),
});

// Create role validation schema
const createRoleSchema = z.object({
  name: z.string().min(2).max(50),
  description: z.string().optional(),
  permissions: z.array(z.string()).optional(),
  inheritsFrom: z.array(z.string()).optional(),
});

// Update role validation schema
const updateRoleSchema = z.object({
  name: z.string().min(2).max(50).optional(),
  description: z.string().optional().nullable(),
  permissions: z.array(z.string()).optional(),
  inheritsFrom: z.array(z.string()).optional(),
});

const errorResponseSchema = z.object({
  message: z.string()
});

// Create OpenAPI routes - export with the correct name pattern for OpenAPI collection
// The name must match the pattern expected by collectOpenAPIRoutes: ${routeName}Routes
export const roleRoutes = new OpenAPIHono();

// Get all roles
roleRoutes.openapi(
  createRoute({
    method: 'get',
    path: '/',
    tags: ['Roles'],
    security: [{ bearerAuth: [] }],
    summary: 'Get all roles',
    description: 'Returns a list of all roles',
    responses: {
      200: {
        description: 'List of roles',
        content: {
          'application/json': {
            schema: z.array(roleSchema),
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
      403: {
        description: 'Forbidden',
        content: {
          'application/json': {
            schema: errorResponseSchema,
          },
        },
      },
    },
  }),
  getAllRoles
);

// Get role by ID
roleRoutes.openapi(
  createRoute({
    method: 'get',
    path: '/:id',
    tags: ['Roles'],
    security: [{ bearerAuth: [] }],
    summary: 'Get role by ID',
    description: 'Returns a role by its ID',
    request: {
      params: z.object({
        id: z.string(),
      }),
    },
    responses: {
      200: {
        description: 'Role details',
        content: {
          'application/json': {
            schema: roleSchema,
          },
        },
      },
      400: {
        description: 'Invalid role ID',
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
      403: {
        description: 'Forbidden',
        content: {
          'application/json': {
            schema: errorResponseSchema,
          },
        },
      },
      404: {
        description: 'Role not found',
        content: {
          'application/json': {
            schema: errorResponseSchema,
          },
        },
      },
    },
  }),
  getRoleById
);

// Create role
roleRoutes.openapi(
  createRoute({
    method: 'post',
    path: '/',
    tags: ['Roles'],
    security: [{ bearerAuth: [] }],
    summary: 'Create a new role',
    description: 'Creates a new role with optional permissions and inheritance',
    request: {
      body: {
        content: {
          'application/json': {
            schema: createRoleSchema,
          },
        },
      },
    },
    responses: {
      201: {
        description: 'Role created successfully',
        content: {
          'application/json': {
            schema: z.object({
              message: z.string(),
              role: roleSchema,
            }),
          },
        },
      },
      400: {
        description: 'Invalid input or role name already exists',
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
      403: {
        description: 'Forbidden',
        content: {
          'application/json': {
            schema: errorResponseSchema,
          },
        },
      },
    },
  }),
  createRole
);

// Update role
roleRoutes.openapi(
  createRoute({
    method: 'put',
    path: '/:id',
    tags: ['Roles'],
    security: [{ bearerAuth: [] }],
    summary: 'Update a role',
    description: 'Updates an existing role',
    request: {
      params: z.object({
        id: z.string(),
      }),
      body: {
        content: {
          'application/json': {
            schema: updateRoleSchema,
          },
        },
      },
    },
    responses: {
      200: {
        description: 'Role updated successfully',
        content: {
          'application/json': {
            schema: z.object({
              message: z.string(),
              role: roleSchema,
            }),
          },
        },
      },
      400: {
        description: 'Invalid input or role name already exists',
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
      403: {
        description: 'Forbidden',
        content: {
          'application/json': {
            schema: errorResponseSchema,
          },
        },
      },
      404: {
        description: 'Role not found',
        content: {
          'application/json': {
            schema: errorResponseSchema,
          },
        },
      },
    },
  }),
  updateRole
);

// Delete role
roleRoutes.openapi(
  createRoute({
    method: 'delete',
    path: '/:id',
    tags: ['Roles'],
    security: [{ bearerAuth: [] }],
    summary: 'Delete a role',
    description: 'Deletes a role by its ID',
    request: {
      params: z.object({
        id: z.string(),
      }),
    },
    responses: {
      200: {
        description: 'Role deleted successfully',
        content: {
          'application/json': {
            schema: z.object({
              message: z.string(),
              success: z.boolean(),
            }),
          },
        },
      },
      400: {
        description: 'Invalid role ID',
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
      403: {
        description: 'Forbidden',
        content: {
          'application/json': {
            schema: errorResponseSchema,
          },
        },
      },
      404: {
        description: 'Role not found',
        content: {
          'application/json': {
            schema: errorResponseSchema,
          },
        },
      },
    },
  }),
  deleteRole
);

// Get all roles
export async function getAllRoles(c: Context) {
  try {
    const rolesList = await roleService.getAllRoles();
    
    return c.json(rolesList);
  } catch (error) {
    logger.error('Get all roles error:', {
      error: error instanceof Error ? error.message : 'Unknown error',
      stack: error instanceof Error ? error.stack : undefined
    });
    throw new HTTPException(500, { message: 'Failed to get roles' });
  }
}

// Get role by ID
export async function getRoleById(c: Context) {
  try {
    const roleId = Number(c.req.param('id'));
    
    if (isNaN(roleId)) {
      throw new HTTPException(400, { message: 'Invalid role ID' });
    }
    
    const role = await roleService.getRoleById(roleId);
    
    if (!role) {
      throw new HTTPException(404, { message: 'Role not found' });
    }
    
    return c.json(role);
  } catch (error) {
    if (error instanceof HTTPException) {
      throw error;
    }
    logger.error('Get role by ID error:', {
      error: error instanceof Error ? error.message : 'Unknown error',
      stack: error instanceof Error ? error.stack : undefined
    });
    throw new HTTPException(500, { message: 'Failed to get role' });
  }
}

// Create role
export async function createRole(c: Context) {
  try {
    const { success, data, error } = await validateRequest(c, createRoleSchema);
    
    if (!success || !data) {
      return c.json({ error }, 400);
    }
    
    // Check if role name is already taken
    const existingRole = await db
      .select()
      .from(roles)
      .where(eq(roles.name, data.name))
      .limit(1);
    
    if (existingRole.length > 0) {
      throw new HTTPException(400, { message: 'Role name already exists' });
    }
    
    // Create role
    const newRole = await roleService.createRole(data);
    
    if (!newRole) {
      throw new HTTPException(500, { message: 'Failed to create role' });
    }
    
    // Get the created role with permissions and inheritance
    const roleWithDetails = await roleService.getRoleById(newRole.id);
    
    return c.json({
      message: 'Role created successfully',
      role: roleWithDetails
    }, 201);
  } catch (error) {
    if (error instanceof HTTPException) {
      throw error;
    }
    logger.error('Create role error:', {
      error: error instanceof Error ? error.message : 'Unknown error',
      stack: error instanceof Error ? error.stack : undefined
    });
    throw new HTTPException(500, { message: 'Failed to create role' });
  }
}

// Update role
export async function updateRole(c: Context) {
  try {
    const roleId = Number(c.req.param('id'));
    
    if (isNaN(roleId)) {
      throw new HTTPException(400, { message: 'Invalid role ID' });
    }
    
    const { success, data, error } = await validateRequest(c, updateRoleSchema);
    
    if (!success || !data) {
      return c.json({ error }, 400);
    }
    
    // Check if role exists
    const existingRole = await roleService.getRoleById(roleId);
    
    if (!existingRole) {
      throw new HTTPException(404, { message: 'Role not found' });
    }
    
    if (data.name) {
      // Check if name is already taken by another role
      const nameExists = await db
        .select()
        .from(roles)
        .where(and(eq(roles.name, data.name), ne(roles.id, roleId)))
        .limit(1);
      
      if (nameExists.length > 0) {
        throw new HTTPException(400, { message: 'Role name already exists' });
      }
    }
    
    // Update role - convert null to undefined for description to match the expected type
    const updateData = {
      ...data,
      description: data.description === null ? undefined : data.description
    };
    
    // Update role
    const updatedRole = await roleService.updateRole(roleId, updateData);
    
    if (!updatedRole) {
      throw new HTTPException(500, { message: 'Failed to update role' });
    }
    
    // Get the updated role with permissions and inheritance
    const roleWithDetails = await roleService.getRoleById(roleId);
    
    return c.json({
      message: 'Role updated successfully',
      role: roleWithDetails
    });
  } catch (error) {
    if (error instanceof HTTPException) {
      throw error;
    }
    logger.error('Update role error:', {
      error: error instanceof Error ? error.message : 'Unknown error',
      stack: error instanceof Error ? error.stack : undefined
    });
    throw new HTTPException(500, { message: 'Failed to update role' });
  }
}

// Delete role
export async function deleteRole(c: Context) {
  try {
    const roleId = Number(c.req.param('id'));
    
    if (isNaN(roleId)) {
      throw new HTTPException(400, { message: 'Invalid role ID' });
    }
    
    // Check if role exists
    const existingRole = await roleService.getRoleById(roleId);
    
    if (!existingRole) {
      throw new HTTPException(404, { message: 'Role not found' });
    }
    
    // Try to delete the role
    try {
      await roleService.deleteRole(roleId);
    } catch (error: any) {
      // Handle specific errors from the service
      if (error.message && error.message.includes('Cannot delete role that is assigned to')) {
        throw new HTTPException(409, { message: error.message });
      }
      if (error.message && error.message.includes('Cannot delete role that is inherited by')) {
        throw new HTTPException(409, { message: error.message });
      }
      throw error;
    }
    
    return c.json({
      message: 'Role deleted successfully'
    });
  } catch (error) {
    if (error instanceof HTTPException) {
      throw error;
    }
    logger.error('Delete role error:', {
      error: error instanceof Error ? error.message : 'Unknown error',
      stack: error instanceof Error ? error.stack : undefined
    });
    throw new HTTPException(500, { message: 'Failed to delete role' });
  }
}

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

// Create role from template schema
const createRoleFromTemplateSchema = z.object({
  template: z.object({
    name: z.string().min(2).max(50),
    description: z.string().optional(),
    permissions: z.array(z.string()),
    inheritsFrom: z.array(z.string()).optional(),
  }),
  tenantId: z.number().optional(),
});

// Create role from template
export async function createRoleFromTemplate(c: Context) {
  try {
    const { success, data, error } = await validateRequest(c, createRoleFromTemplateSchema);
    
    if (!success || !data) {
      return c.json({ error }, 400);
    }
    
    // Ensure description is provided as required by RoleTemplate
    const template: roleService.RoleTemplate = {
      name: data.template.name,
      description: data.template.description || '', // Provide empty string if undefined
      permissions: data.template.permissions,
      inheritsFrom: data.template.inheritsFrom
    };
    
    const newRole = await roleService.createRoleFromTemplate(template, data.tenantId);
    
    if (!newRole) {
      throw new HTTPException(500, { message: 'Failed to create role from template' });
    }
    
    // Get the created role with permissions and inheritance
    const roleWithDetails = await roleService.getRoleById(newRole.id);
    
    return c.json({
      message: 'Role created successfully from template',
      role: roleWithDetails
    }, 201);
  } catch (error) {
    if (error instanceof HTTPException) {
      throw error;
    }
    logger.error('Create role from template error:', {
      error: error instanceof Error ? error.message : 'Unknown error',
      stack: error instanceof Error ? error.stack : undefined
    });
    throw new HTTPException(500, { message: 'Failed to create role from template' });
  }
}

// Get inherited roles
export async function getInheritedRoles(c: Context) {
  try {
    const roleId = Number(c.req.param('id'));
    
    if (isNaN(roleId)) {
      throw new HTTPException(400, { message: 'Invalid role ID' });
    }
    
    const inheritedRoles = await roleService.getInheritedRoles(roleId);
    
    return c.json({
      roleId,
      inheritedRoles
    });
  } catch (error) {
    logger.error('Get inherited roles error:', {
      error: error instanceof Error ? error.message : 'Unknown error',
      stack: error instanceof Error ? error.stack : undefined
    });
    throw new HTTPException(500, { message: 'Failed to get inherited roles' });
  }
}

// Get roles inheriting from
export async function getRolesInheritingFrom(c: Context) {
  try {
    const roleId = Number(c.req.param('id'));
    
    if (isNaN(roleId)) {
      throw new HTTPException(400, { message: 'Invalid role ID' });
    }
    
    const inheritingRoles = await roleService.getRolesInheritingFrom(roleId);
    
    return c.json({
      roleId,
      inheritingRoles
    });
  } catch (error) {
    logger.error('Get roles inheriting from error:', {
      error: error instanceof Error ? error.message : 'Unknown error',
      stack: error instanceof Error ? error.stack : undefined
    });
    throw new HTTPException(500, { message: 'Failed to get roles inheriting from' });
  }
}

// Add permission to role
export async function addPermissionToRole(c: Context) {
  try {
    const roleId = Number(c.req.param('id'));
    const permissionName = c.req.param('permission');
    
    if (isNaN(roleId)) {
      throw new HTTPException(400, { message: 'Invalid role ID' });
    }
    
    if (!permissionName) {
      throw new HTTPException(400, { message: 'Permission name is required' });
    }
    
    const success = await roleService.addPermissionToRole(roleId, permissionName);
    
    if (!success) {
      throw new HTTPException(500, { message: 'Failed to add permission to role' });
    }
    
    return c.json({
      message: 'Permission added successfully to role'
    });
  } catch (error) {
    logger.error('Add permission to role error:', {
      error: error instanceof Error ? error.message : 'Unknown error',
      stack: error instanceof Error ? error.stack : undefined
    });
    throw new HTTPException(500, { message: 'Failed to add permission to role' });
  }
}

// Remove permission from role
export async function removePermissionFromRole(c: Context) {
  try {
    const roleId = Number(c.req.param('id'));
    const permissionName = c.req.param('permission');
    
    if (isNaN(roleId)) {
      throw new HTTPException(400, { message: 'Invalid role ID' });
    }
    
    if (!permissionName) {
      throw new HTTPException(400, { message: 'Permission name is required' });
    }
    
    const success = await roleService.removePermissionFromRole(roleId, permissionName);
    
    if (!success) {
      throw new HTTPException(500, { message: 'Failed to remove permission from role' });
    }
    
    return c.json({
      message: 'Permission removed successfully from role'
    });
  } catch (error) {
    logger.error('Remove permission from role error:', {
      error: error instanceof Error ? error.message : 'Unknown error',
      stack: error instanceof Error ? error.stack : undefined
    });
    throw new HTTPException(500, { message: 'Failed to remove permission from role' });
  }
}

// Get role hierarchy
export async function getRoleHierarchy(c: Context) {
  try {
    const hierarchy = await roleHierarchy.generateRoleHierarchy();
    
    return c.json({
      message: 'Role hierarchy retrieved successfully',
      hierarchy
    });
  } catch (error) {
    logger.error('Get role hierarchy error:', {
      error: error instanceof Error ? error.message : 'Unknown error',
      stack: error instanceof Error ? error.stack : undefined
    });
    throw new HTTPException(500, { message: 'Failed to get role hierarchy' });
  }
}

// Get role hierarchy as Mermaid diagram
export async function getRoleHierarchyDiagram(c: Context) {
  try {
    const diagram = await roleHierarchy.generateRoleMermaidDiagram();
    
    return c.json({
      message: 'Role hierarchy diagram retrieved successfully',
      diagram
    });
  } catch (error) {
    logger.error('Get role hierarchy diagram error:', {
      error: error instanceof Error ? error.message : 'Unknown error',
      stack: error instanceof Error ? error.stack : undefined
    });
    throw new HTTPException(500, { message: 'Failed to get role hierarchy diagram' });
  }
}

// Get roles list with inheritance details
export async function getRolesWithInheritance(c: Context) {
  try {
    const roles = await roleHierarchy.generateRolesList();
    
    return c.json({
      message: 'Roles with inheritance retrieved successfully',
      roles
    });
  } catch (error) {
    logger.error('Get roles with inheritance error:', {
      error: error instanceof Error ? error.message : 'Unknown error',
      stack: error instanceof Error ? error.stack : undefined
    });
    throw new HTTPException(500, { message: 'Failed to get roles with inheritance' });
  }
}

// Bulk add permissions to role schema
const bulkAddPermissionsSchema = z.object({
  permissions: z.array(z.string()),
});

// Bulk add permissions to role
export async function bulkAddPermissionsToRole(c: Context) {
  try {
    const roleId = Number(c.req.param('id'));
    
    if (isNaN(roleId)) {
      throw new HTTPException(400, { message: 'Invalid role ID' });
    }
    
    const { success, data, error } = await validateRequest(c, bulkAddPermissionsSchema);
    
    if (!success || !data) {
      return c.json({ error }, 400);
    }
    
    // Check if role exists
    const existingRole = await roleService.getRoleById(roleId);
    
    if (!existingRole) {
      throw new HTTPException(404, { message: 'Role not found' });
    }
    
    // Add permissions to role
    const results = await Promise.all(
      data.permissions.map(async (permissionName) => {
        try {
          const success = await roleService.addPermissionToRole(roleId, permissionName);
          return { permissionName, success };
        } catch (error) {
          return { permissionName, success: false, error: error instanceof Error ? error.message : 'Unknown error' };
        }
      })
    );
    
    const successCount = results.filter(r => r.success).length;
    const failureCount = results.length - successCount;
    
    return c.json({
      message: `Added ${successCount} permissions to role, ${failureCount} failed`,
      results
    });
  } catch (error) {
    if (error instanceof HTTPException) {
      throw error;
    }
    logger.error('Bulk add permissions to role error:', {
      error: error instanceof Error ? error.message : 'Unknown error',
      stack: error instanceof Error ? error.stack : undefined
    });
    throw new HTTPException(500, { message: 'Failed to add permissions to role' });
  }
}

// Bulk create roles schema
const bulkCreateRolesSchema = z.object({
  roles: z.array(z.object({
    name: z.string().min(2).max(50),
    description: z.string().optional(),
    permissions: z.array(z.string()).optional(),
    inheritsFrom: z.array(z.string()).optional(),
  })),
});

// Bulk create roles
export async function bulkCreateRoles(c: Context) {
  try {
    const { success, data, error } = await validateRequest(c, bulkCreateRolesSchema);
    
    if (!success || !data) {
      return c.json({ error }, 400);
    }
    
    // Create roles
    const results = await Promise.all(
      data.roles.map(async (roleData) => {
        try {
          const role = await roleService.createRole(roleData);
          return { name: roleData.name, success: true, role };
        } catch (error) {
          return { name: roleData.name, success: false, error: error instanceof Error ? error.message : 'Unknown error' };
        }
      })
    );
    
    const successCount = results.filter(r => r.success).length;
    const failureCount = results.length - successCount;
    
    return c.json({
      message: `Created ${successCount} roles, ${failureCount} failed`,
      results
    }, 201);
  } catch (error) {
    if (error instanceof HTTPException) {
      throw error;
    }
    logger.error('Bulk create roles error:', {
      error: error instanceof Error ? error.message : 'Unknown error',
      stack: error instanceof Error ? error.stack : undefined
    });
    throw new HTTPException(500, { message: 'Failed to create roles' });
  }
} 