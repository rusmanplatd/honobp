import type { Context } from 'hono';
import { HTTPException } from 'hono/http-exception';
import { z } from 'zod';
import { validateRequest } from '../utils/validator';
import { logger } from '../utils/observability';
import { db } from '../db';
import { conditionalPermissions, permissions, roles } from '../db/schema';
import { eq, and } from 'drizzle-orm';
import * as permissionService from '../services/permission.service';
import type { ConditionalPermission } from '../db/schema';

// Define the condition type to avoid circular reference
type ConditionType = {
  type: string;
  field?: string;
  operator?: string;
  value?: any;
  conditions?: ConditionType[];
};

// Define schemas for validation and OpenAPI
export const conditionSchema: z.ZodType<ConditionType> = z.lazy(() => 
  z.object({
    type: z.string(),
    field: z.string().optional(),
    operator: z.string().optional(),
    value: z.any().optional(),
    conditions: z.array(conditionSchema).optional(),
  })
);

export const createConditionalPermissionSchema = z.object({
  roleId: z.string().length(26),
  permissionName: z.string(),
  condition: conditionSchema,
  description: z.string().optional(),
});

export const updateConditionalPermissionSchema = z.object({
  condition: conditionSchema.optional(),
  description: z.string().optional(),
});

export const conditionalPermissionSchema = z.object({
  id: z.string().length(26),
  roleId: z.string().length(26),
  permissionId: z.string().length(26),
  condition: conditionSchema,
  description: z.string().nullable(),
  createdAt: z.string().datetime(),
  updatedAt: z.string().datetime(),
});

export const conditionalPermissionResponseSchema = z.object({
  success: z.boolean(),
  data: conditionalPermissionSchema,
});

export const conditionalPermissionsResponseSchema = z.object({
  success: z.boolean(),
  data: z.array(conditionalPermissionSchema),
});

/**
 * Get all conditional permissions
 */
export async function getAllConditionalPermissions(c: Context) {
  try {
    const conditionalPermsList = await db
      .select({
        conditionalPermission: conditionalPermissions,
        permission: permissions,
        role: roles,
      })
      .from(conditionalPermissions)
      .innerJoin(permissions, eq(conditionalPermissions.permissionId, permissions.id))
      .innerJoin(roles, eq(conditionalPermissions.roleId, roles.id));
    
    const formattedPermissions = conditionalPermsList.map(item => ({
      ...item.conditionalPermission,
      permissionName: item.permission.name,
      roleName: item.role.name,
    }));
    
    return c.json({
      success: true,
      data: formattedPermissions,
    });
  } catch (error) {
    logger.error('Error getting all conditional permissions:', {
      error: error instanceof Error ? error.message : 'Unknown error',
      stack: error instanceof Error ? error.stack : undefined,
    });
    throw new HTTPException(500, { message: 'Failed to get conditional permissions' });
  }
}

/**
 * Get conditional permission by ID
 */
export async function getConditionalPermissionById(c: Context) {
  try {
    const id = c.req.param('id');
    
    if (!id || id.length !== 26) {
      throw new HTTPException(400, { message: 'Invalid conditional permission ID' });
    }
    
    const result = await db
      .select({
        conditionalPermission: conditionalPermissions,
        permission: permissions,
        role: roles,
      })
      .from(conditionalPermissions)
      .innerJoin(permissions, eq(conditionalPermissions.permissionId, permissions.id))
      .innerJoin(roles, eq(conditionalPermissions.roleId, roles.id))
      .where(eq(conditionalPermissions.id, id))
      .limit(1)
      .then(rows => rows[0] || null);
    
    if (!result) {
      throw new HTTPException(404, { message: 'Conditional permission not found' });
    }
    
    const formattedPermission = {
      ...result.conditionalPermission,
      permissionName: result.permission.name,
      roleName: result.role.name,
    };
    
    return c.json({
      success: true,
      data: formattedPermission,
    });
  } catch (error) {
    if (error instanceof HTTPException) {
      throw error;
    }
    logger.error('Error getting conditional permission by ID:', {
      error: error instanceof Error ? error.message : 'Unknown error',
      stack: error instanceof Error ? error.stack : undefined,
    });
    throw new HTTPException(500, { message: 'Failed to get conditional permission' });
  }
}

/**
 * Create a new conditional permission
 */
export async function createConditionalPermission(c: Context) {
  try {
    const { success, data, error } = await validateRequest(c, createConditionalPermissionSchema);
    
    if (!success || !data) {
      return c.json({ success: false, error }, 400);
    }
    
    const conditionalPerm = await permissionService.createConditionalPermission(data);
    
    return c.json({
      success: true,
      message: 'Conditional permission created successfully',
      data: conditionalPerm,
    }, 201);
  } catch (error) {
    logger.error('Error creating conditional permission:', {
      error: error instanceof Error ? error.message : 'Unknown error',
      stack: error instanceof Error ? error.stack : undefined,
    });
    throw new HTTPException(500, { message: 'Failed to create conditional permission' });
  }
}

/**
 * Update a conditional permission
 */
export async function updateConditionalPermission(c: Context) {
  try {
    const id = c.req.param('id');
    
    if (!id || id.length !== 26) {
      throw new HTTPException(400, { message: 'Invalid conditional permission ID' });
    }
    
    const { success, data, error } = await validateRequest(c, updateConditionalPermissionSchema);
    
    if (!success || !data) {
      return c.json({ success: false, error }, 400);
    }
    
    // Check if conditional permission exists
    const existingPerm = await db
      .select()
      .from(conditionalPermissions)
      .where(eq(conditionalPermissions.id, id))
      .limit(1)
      .then(rows => rows[0] || null);
    
    if (!existingPerm) {
      throw new HTTPException(404, { message: 'Conditional permission not found' });
    }
    
    // Update conditional permission
    const [updatedPerm] = await db
      .update(conditionalPermissions)
      .set({
        condition: data.condition || existingPerm.condition,
        description: data.description,
        updatedAt: new Date(),
      })
      .where(eq(conditionalPermissions.id, id))
      .returning();
    
    return c.json({
      success: true,
      message: 'Conditional permission updated successfully',
      data: updatedPerm,
    });
  } catch (error) {
    if (error instanceof HTTPException) {
      throw error;
    }
    logger.error('Error updating conditional permission:', {
      error: error instanceof Error ? error.message : 'Unknown error',
      stack: error instanceof Error ? error.stack : undefined,
    });
    throw new HTTPException(500, { message: 'Failed to update conditional permission' });
  }
}

/**
 * Delete a conditional permission
 */
export async function deleteConditionalPermission(c: Context) {
  try {
    const id = c.req.param('id');
    
    if (!id || id.length !== 26) {
      throw new HTTPException(400, { message: 'Invalid conditional permission ID' });
    }
    
    // Check if conditional permission exists
    const existingPerm = await db
      .select()
      .from(conditionalPermissions)
      .where(eq(conditionalPermissions.id, id))
      .limit(1)
      .then(rows => rows[0] || null);
    
    if (!existingPerm) {
      throw new HTTPException(404, { message: 'Conditional permission not found' });
    }
    
    // Delete conditional permission
    await db
      .delete(conditionalPermissions)
      .where(eq(conditionalPermissions.id, id));
    
    return c.json({
      success: true,
      message: 'Conditional permission deleted successfully',
    });
  } catch (error) {
    if (error instanceof HTTPException) {
      throw error;
    }
    logger.error('Error deleting conditional permission:', {
      error: error instanceof Error ? error.message : 'Unknown error',
      stack: error instanceof Error ? error.stack : undefined,
    });
    throw new HTTPException(500, { message: 'Failed to delete conditional permission' });
  }
}

/**
 * Test a conditional permission against a context
 */
export async function testConditionalPermission(c: Context) {
  try {
    const id = c.req.param('id');
    
    if (!id || id.length !== 26) {
      throw new HTTPException(400, { message: 'Invalid conditional permission ID' });
    }
    
    // Get the context from request body
    const context = await c.req.json();
    
    if (!context || typeof context !== 'object') {
      throw new HTTPException(400, { message: 'Invalid context provided' });
    }
    
    // Get the conditional permission
    const conditionalPerm = await db
      .select()
      .from(conditionalPermissions)
      .where(eq(conditionalPermissions.id, id))
      .limit(1)
      .then(rows => rows[0] || null);
    
    if (!conditionalPerm) {
      throw new HTTPException(404, { message: 'Conditional permission not found' });
    }
    
    // Use the evaluateCondition function from permission service
    const result = permissionService.evaluateCondition ?
      permissionService.evaluateCondition(conditionalPerm.condition, context) :
      false; // Fallback if the function is not available
    
    return c.json({
      success: true,
      data: {
        result,
        condition: conditionalPerm.condition,
        context,
      },
    });
  } catch (error) {
    if (error instanceof HTTPException) {
      throw error;
    }
    logger.error('Error testing conditional permission:', {
      error: error instanceof Error ? error.message : 'Unknown error',
      stack: error instanceof Error ? error.stack : undefined,
    });
    throw new HTTPException(500, { message: 'Failed to test conditional permission' });
  }
}

/**
 * Get all conditional permissions for a role
 */
export async function getConditionalPermissionsByRole(c: Context) {
  try {
    const roleId = c.req.param('roleId');
    
    if (!roleId || roleId.length !== 26) {
      throw new HTTPException(400, { message: 'Invalid role ID' });
    }
    
    // Check if role exists
    const role = await db
      .select()
      .from(roles)
      .where(eq(roles.id, roleId))
      .limit(1)
      .then(rows => rows[0] || null);
    
    if (!role) {
      throw new HTTPException(404, { message: 'Role not found' });
    }
    
    // Get conditional permissions for the role
    const conditionalPermsList = await db
      .select({
        conditionalPermission: conditionalPermissions,
        permission: permissions,
      })
      .from(conditionalPermissions)
      .innerJoin(permissions, eq(conditionalPermissions.permissionId, permissions.id))
      .where(eq(conditionalPermissions.roleId, roleId));
    
    const formattedPermissions = conditionalPermsList.map(item => ({
      ...item.conditionalPermission,
      permissionName: item.permission.name,
    }));
    
    return c.json({
      success: true,
      data: formattedPermissions,
    });
  } catch (error) {
    if (error instanceof HTTPException) {
      throw error;
    }
    logger.error('Error getting conditional permissions by role:', {
      error: error instanceof Error ? error.message : 'Unknown error',
      stack: error instanceof Error ? error.stack : undefined,
    });
    throw new HTTPException(500, { message: 'Failed to get conditional permissions' });
  }
} 