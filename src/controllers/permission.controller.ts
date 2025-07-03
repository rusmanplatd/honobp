import type { Context } from 'hono';
import { PermissionService } from '../services/permission.service';
import { z } from 'zod';
import { zValidator } from '@hono/zod-validator';
import { HTTPException } from 'hono/http-exception';
import { db } from '../db';
import { permissions } from '../db/schema';
import { eq, and } from 'drizzle-orm';
import { validateRequest } from '../utils/validator';
import { logger } from '../utils/observability';
import { PermissionSchema, ErrorSchema, PaginationSchema } from '../utils/openapi';
import { createPermissionSchema, updatePermissionSchema, assignPermissionSchema, permissionIdParamSchema, permissionSchema, permissionResponseSchema, permissionsResponseSchema, successResponseSchema, errorResponseSchema } from '../schemas/permission.schema';

const permissionService = new PermissionService();

// Routes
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
    const permissionId = c.req.param('id');
    
    if (!permissionId) {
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
    const permissionId = c.req.param('id');
    
    if (!permissionId) {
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
      
      if (nameExists.length > 0 && nameExists[0]?.id !== permissionId) {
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
    const permissionId = c.req.param('id');
    
    if (!permissionId) {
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