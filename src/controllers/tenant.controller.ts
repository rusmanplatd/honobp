import type { Context } from 'hono';
import { HTTPException } from 'hono/http-exception';
import * as tenantService from '../services/tenant.service';
import { isValidUlid } from '../utils/ulid';
import { logger } from '../utils/observability';
import { z } from 'zod';
import { TenantSchema, ErrorSchema, PaginationSchema } from '../utils/openapi';
import { db } from '../db';
import { eq, sql } from 'drizzle-orm';
import { userTenants, roles, permissions, tenants } from '../db/schema';

// OpenAPI schemas
export const tenantSchema = TenantSchema;

export const tenantResponseSchema = z.object({
  success: z.boolean(),
  data: tenantSchema
});

export const tenantsResponseSchema = z.object({
  success: z.boolean(),
  data: z.array(tenantSchema),
  pagination: PaginationSchema.optional()
});

export const tenantTreeResponseSchema = z.object({
  success: z.boolean(),
  data: z.object({
    tenant: tenantSchema,
    ancestors: z.array(tenantSchema),
    descendants: z.array(tenantSchema)
  })
});

export const createTenantSchema = z.object({
  name: z.string().min(1, 'Name is required'),
  domain: z.string().min(1, 'Domain is required'),
  status: z.enum(['active', 'inactive']).default('active').optional(),
  settings: z.string().or(z.record(z.any())).optional(),
  metadata: z.record(z.any()).optional(),
  parentId: z.string().length(26).optional(),
  inheritSettings: z.boolean().default(true).optional(),
  branding: z.record(z.any()).optional(),
  usageQuota: z.number().optional(),
});

export const updateTenantSchema = z.object({
  name: z.string().optional(),
  domain: z.string().optional(),
  status: z.enum(['active', 'inactive', 'suspended']).optional(),
  settings: z.string().or(z.record(z.any())).optional(),
  metadata: z.record(z.any()).optional(),
  parentId: z.string().length(26).nullable().optional(),
  inheritSettings: z.boolean().optional(),
  branding: z.record(z.any()).optional(),
  usageQuota: z.number().optional(),
});

export const errorResponseSchema = ErrorSchema;

export const successResponseSchema = z.object({
  success: z.boolean()
});

/**
 * Get all tenants
 */
export const getAllTenants = async (c: Context) => {
  try {
    // Check if we should include inactive tenants
    const includeInactive = c.req.query('includeInactive') === 'true';
    
    const tenants = await tenantService.getAllTenants(includeInactive);
    return c.json({ tenants });
  } catch (error) {
    logger.error('Error getting all tenants', {
      error: error instanceof Error ? error.message : 'Unknown error',
      stack: error instanceof Error ? error.stack : undefined,
    });
    throw new HTTPException(500, { message: 'Failed to retrieve tenants' });
  }
};

/**
 * Get tenant by ID
 */
export const getTenantById = async (c: Context) => {
  try {
    const id = c.req.param('id');
    
    // Validate ULID format
    if (!isValidUlid(id)) {
      return c.json({ error: 'Invalid tenant ID format' }, 400);
    }
    
    const tenant = await tenantService.getTenantById(id);
    
    if (!tenant) {
      return c.json({ error: 'Tenant not found' }, 404);
    }
    
    return c.json({ tenant });
  } catch (error) {
    logger.error('Error getting tenant by ID', {
      error: error instanceof Error ? error.message : 'Unknown error',
      stack: error instanceof Error ? error.stack : undefined,
      tenantId: c.req.param('id')
    });
    throw new HTTPException(500, { message: 'Failed to retrieve tenant' });
  }
};

/**
 * Create a new tenant
 */
export const createTenant = async (c: Context) => {
  try {
    const data = await c.req.json();
    
    // Validate request body
    const validationResult = createTenantSchema.safeParse(data);
    if (!validationResult.success) {
      return c.json({ error: validationResult.error.message }, 400);
    }
    
    // Convert settings to string if it's an object
    const tenantData = {
      ...validationResult.data,
      settings: validationResult.data.settings ? 
        (typeof validationResult.data.settings === 'string' ? 
          validationResult.data.settings : 
          JSON.stringify(validationResult.data.settings)) : 
        null
    };
    
    const tenant = await tenantService.createTenant(tenantData);
    return c.json({ tenant }, 201);
  } catch (error) {
    logger.error('Error creating tenant', {
      error: error instanceof Error ? error.message : 'Unknown error',
      stack: error instanceof Error ? error.stack : undefined,
    });
    throw new HTTPException(500, { message: 'Failed to create tenant' });
  }
};

/**
 * Update a tenant
 */
export const updateTenant = async (c: Context) => {
  try {
    const id = c.req.param('id');
    
    // Validate ULID format
    if (!isValidUlid(id)) {
      return c.json({ error: 'Invalid tenant ID format' }, 400);
    }
    
    const data = await c.req.json();
    
    // Validate request body
    const validationResult = updateTenantSchema.safeParse(data);
    if (!validationResult.success) {
      return c.json({ error: validationResult.error.message }, 400);
    }
    
    // Convert settings to string if it's an object
    const tenantData = {
      ...validationResult.data,
      settings: validationResult.data.settings ? 
        (typeof validationResult.data.settings === 'string' ? 
          validationResult.data.settings : 
          JSON.stringify(validationResult.data.settings)) : 
        undefined
    };
    
    const tenant = await tenantService.updateTenant(id, tenantData);
    
    if (!tenant) {
      return c.json({ error: 'Tenant not found' }, 404);
    }
    
    return c.json({ tenant });
  } catch (error) {
    logger.error('Error updating tenant', {
      error: error instanceof Error ? error.message : 'Unknown error',
      stack: error instanceof Error ? error.stack : undefined,
      tenantId: c.req.param('id')
    });
    throw new HTTPException(500, { message: 'Failed to update tenant' });
  }
};

/**
 * Delete a tenant
 */
export const deleteTenant = async (c: Context) => {
  try {
    const id = c.req.param('id');
    
    // Validate ULID format
    if (!isValidUlid(id)) {
      return c.json({ error: 'Invalid tenant ID format' }, 400);
    }
    
    const result = await tenantService.deleteTenant(id);
    
    if (!result) {
      return c.json({ error: 'Tenant not found' }, 404);
    }
    
    return c.json({ success: true });
  } catch (error) {
    logger.error('Error deleting tenant', {
      error: error instanceof Error ? error.message : 'Unknown error',
      stack: error instanceof Error ? error.stack : undefined,
      tenantId: c.req.param('id')
    });
    throw new HTTPException(500, { message: 'Failed to delete tenant' });
  }
};

/**
 * Get tenant children
 */
export const getTenantChildren = async (c: Context) => {
  try {
    const id = c.req.param('id');
    
    // Validate ULID format
    if (!isValidUlid(id)) {
      return c.json({ success: false, message: 'Invalid tenant ID format' }, 400);
    }
    
    // Get child tenants
    const children = await tenantService.getChildTenants(id);
    return c.json({ success: true, data: children });
  } catch (error) {
    logger.error('Error getting tenant children', {
      error: error instanceof Error ? error.message : 'Unknown error',
      stack: error instanceof Error ? error.stack : undefined,
      tenantId: c.req.param('id')
    });
    throw new HTTPException(500, { message: 'Failed to retrieve tenant children' });
  }
};

/**
 * Get tenant ancestors
 */
export const getTenantAncestors = async (c: Context) => {
  try {
    const id = c.req.param('id');
    
    // Validate ULID format
    if (!isValidUlid(id)) {
      return c.json({ success: false, message: 'Invalid tenant ID format' }, 400);
    }
    
    const ancestors = await tenantService.getTenantAncestors(id);
    return c.json({ success: true, data: ancestors });
  } catch (error) {
    logger.error('Error getting tenant ancestors', {
      error: error instanceof Error ? error.message : 'Unknown error',
      stack: error instanceof Error ? error.stack : undefined,
      tenantId: c.req.param('id')
    });
    throw new HTTPException(500, { message: 'Failed to retrieve tenant ancestors' });
  }
};

/**
 * Get tenant tree (ancestors and descendants)
 */
export const getTenantTree = async (c: Context) => {
  try {
    const id = c.req.param('id');
    
    // Validate ULID format
    if (!isValidUlid(id)) {
      return c.json({ success: false, message: 'Invalid tenant ID format' }, 400);
    }
    
    const tenant = await tenantService.getTenantById(id);
    
    if (!tenant) {
      return c.json({ success: false, message: 'Tenant not found' }, 404);
    }
    
    const ancestors = await tenantService.getTenantAncestors(id);
    const descendants = await tenantService.getTenantDescendants(id);
    
    return c.json({
      success: true,
      data: {
        tenant,
        ancestors,
        descendants
      }
    });
  } catch (error) {
    logger.error('Error getting tenant tree', {
      error: error instanceof Error ? error.message : 'Unknown error',
      stack: error instanceof Error ? error.stack : undefined,
      tenantId: c.req.param('id')
    });
    throw new HTTPException(500, { message: 'Failed to retrieve tenant tree' });
  }
};

/**
 * Get root tenants (tenants without parents)
 */
export const getRootTenants = async (c: Context) => {
  try {
    const rootTenants = await tenantService.getRootTenants();
    return c.json({ success: true, data: rootTenants });
  } catch (error) {
    logger.error('Error getting root tenants', {
      error: error instanceof Error ? error.message : 'Unknown error',
      stack: error instanceof Error ? error.stack : undefined,
    });
    throw new HTTPException(500, { message: 'Failed to retrieve root tenants' });
  }
};

/**
 * Add user to tenant
 */
export const addUserToTenant = async (c: Context) => {
  try {
    const id = c.req.param('id');
    const userId = c.req.param('userId') || '';
    const body = await c.req.json();
    const isPrimary = body.isPrimary === true;
    
    // Validate ULID format
    if (!isValidUlid(id)) {
      return c.json({ success: false, message: 'Invalid tenant ID format' }, 400);
    }
    
    if (!isValidUlid(userId)) {
      return c.json({ success: false, message: 'Invalid user ID format' }, 400);
    }
    
    // Add user to tenant
    const result = await tenantService.addUserToTenant(userId, id, isPrimary);
    
    if (result) {
      return c.json({
        success: true,
        message: `User added to tenant successfully`
      });
    } else {
      return c.json({ success: false, message: 'Failed to add user to tenant' }, 500);
    }
  } catch (error) {
    logger.error('Error adding user to tenant', {
      error: error instanceof Error ? error.message : 'Unknown error',
      stack: error instanceof Error ? error.stack : undefined,
      tenantId: c.req.param('id'),
      userId: c.req.param('userId')
    });
    throw new HTTPException(500, { message: 'Failed to add user to tenant' });
  }
};

/**
 * Remove user from tenant
 */
export const removeUserFromTenant = async (c: Context) => {
  try {
    const id = c.req.param('id');
    const userId = c.req.param('userId');
    
    // Validate ULID format
    if (!isValidUlid(id)) {
      return c.json({ success: false, message: 'Invalid tenant ID format' }, 400);
    }
    
    if (!isValidUlid(userId)) {
      return c.json({ success: false, message: 'Invalid user ID format' }, 400);
    }
    
    // Remove user from tenant
    const result = await tenantService.removeUserFromTenant(userId, id);
    
    if (result) {
      return c.json({
        success: true,
        message: `User removed from tenant successfully`
      });
    } else {
      return c.json({ success: false, message: 'Failed to remove user from tenant' }, 500);
    }
  } catch (error) {
    logger.error('Error removing user from tenant', {
      error: error instanceof Error ? error.message : 'Unknown error',
      stack: error instanceof Error ? error.stack : undefined,
      tenantId: c.req.param('id'),
      userId: c.req.param('userId')
    });
    throw new HTTPException(500, { message: 'Failed to remove user from tenant' });
  }
};

/**
 * Set user's primary tenant
 */
export const setUserPrimaryTenant = async (c: Context) => {
  try {
    const id = c.req.param('id');
    const userId = c.req.param('userId');
    
    // Validate ULID format
    if (!isValidUlid(id)) {
      return c.json({ success: false, message: 'Invalid tenant ID format' }, 400);
    }
    
    if (!isValidUlid(userId)) {
      return c.json({ success: false, message: 'Invalid user ID format' }, 400);
    }
    
    // Set primary tenant
    const result = await tenantService.setUserPrimaryTenant(userId, id);
    
    if (result) {
      return c.json({
        success: true,
        message: `Tenant set as primary for user successfully`
      });
    } else {
      return c.json({ success: false, message: 'Failed to set primary tenant' }, 500);
    }
  } catch (error) {
    logger.error('Error setting primary tenant', {
      error: error instanceof Error ? error.message : 'Unknown error',
      stack: error instanceof Error ? error.stack : undefined,
      tenantId: c.req.param('id'),
      userId: c.req.param('userId')
    });
    throw new HTTPException(500, { message: 'Failed to set primary tenant' });
  }
};

/**
 * Get current tenant
 */
export const getCurrentTenant = async (c: Context) => {
  try {
    // Get user from context
    const user = c.get('user');
    
    if (!user) {
      return c.json({ success: false, message: 'Authentication required' }, 401);
    }
    
    // Get current tenant ID from user object
    const tenantId = user.currentTenantId;
    
    logger.debug('Current tenant ID from user object', { 
      tenantId, 
      user: JSON.stringify(user),
      isValidUlid: tenantId ? isValidUlid(tenantId) : false 
    });
    
    if (!tenantId) {
      return c.json({ success: false, message: 'No current tenant found' }, 404);
    }
    
    try {
      // Get tenant details
      const tenant = await tenantService.getTenantById(tenantId);
      
      logger.debug('Tenant from database', { 
        tenant: tenant ? JSON.stringify(tenant) : null 
      });
      
      if (!tenant) {
        return c.json({ success: false, message: 'Tenant not found' }, 404);
      }
      
      return c.json({ success: true, data: tenant });
    } catch (error) {
      logger.error('Error retrieving tenant', {
        error: error instanceof Error ? error.message : 'Unknown error',
        tenantId
      });
      return c.json({ success: false, message: 'Failed to retrieve tenant' }, 500);
    }
  } catch (error) {
    logger.error('Error getting current tenant', {
      error: error instanceof Error ? error.message : 'Unknown error',
      stack: error instanceof Error ? error.stack : undefined,
    });
    throw new HTTPException(500, { message: 'Failed to retrieve current tenant' });
  }
};

/**
 * Get tenant analytics
 */
export const getTenantAnalytics = async (c: Context) => {
  try {
    const tenantId = c.req.param('id');
    
    // Validate ULID format
    if (!isValidUlid(tenantId)) {
      return c.json({ error: 'Invalid tenant ID format' }, 400);
    }
    
    const analytics = await tenantService.getTenantAnalytics(tenantId);
    
    if (!analytics) {
      return c.json({ error: 'Tenant not found or analytics unavailable' }, 404);
    }
    
    return c.json({ analytics });
  } catch (error) {
    logger.error('Error getting tenant analytics', {
      error: error instanceof Error ? error.message : 'Unknown error',
      stack: error instanceof Error ? error.stack : undefined,
      tenantId: c.req.param('id')
    });
    throw new HTTPException(500, { message: 'Failed to retrieve tenant analytics' });
  }
};

/**
 * Bulk create tenants
 */
export const bulkCreateTenants = async (c: Context) => {
  try {
    const data = await c.req.json();
    
    if (!data.tenants || !Array.isArray(data.tenants)) {
      return c.json({ error: 'Invalid request: tenants array is required' }, 400);
    }
    
    const result = await tenantService.bulkCreateTenants(data.tenants);
    
    return c.json({
      success: result.success,
      failed: result.failed,
      summary: {
        total: data.tenants.length,
        successful: result.success.length,
        failed: result.failed.length
      }
    });
  } catch (error) {
    logger.error('Error bulk creating tenants', {
      error: error instanceof Error ? error.message : 'Unknown error',
      stack: error instanceof Error ? error.stack : undefined,
    });
    throw new HTTPException(500, { message: 'Failed to bulk create tenants' });
  }
};

/**
 * Archive a tenant
 */
export const archiveTenant = async (c: Context) => {
  try {
    const tenantId = c.req.param('id');
    const data = await c.req.json().catch(() => ({}));
    
    // Validate ULID format
    if (!isValidUlid(tenantId)) {
      return c.json({ error: 'Invalid tenant ID format' }, 400);
    }
    
    const success = await tenantService.archiveTenant(tenantId, data.reason);
    
    if (!success) {
      return c.json({ error: 'Failed to archive tenant or tenant not found' }, 404);
    }
    
    return c.json({ 
      message: 'Tenant archived successfully',
      tenantId,
      reason: data.reason || 'Manual archive'
    });
  } catch (error) {
    logger.error('Error archiving tenant', {
      error: error instanceof Error ? error.message : 'Unknown error',
      stack: error instanceof Error ? error.stack : undefined,
      tenantId: c.req.param('id')
    });
    throw new HTTPException(500, { message: 'Failed to archive tenant' });
  }
};

/**
 * Restore an archived tenant
 */
export const restoreTenant = async (c: Context) => {
  try {
    const tenantId = c.req.param('id');
    
    // Validate ULID format
    if (!isValidUlid(tenantId)) {
      return c.json({ error: 'Invalid tenant ID format' }, 400);
    }
    
    const success = await tenantService.restoreTenant(tenantId);
    
    if (!success) {
      return c.json({ error: 'Failed to restore tenant or tenant not found/not archived' }, 404);
    }
    
    return c.json({ 
      message: 'Tenant restored successfully',
      tenantId
    });
  } catch (error) {
    logger.error('Error restoring tenant', {
      error: error instanceof Error ? error.message : 'Unknown error',
      stack: error instanceof Error ? error.stack : undefined,
      tenantId: c.req.param('id')
    });
    throw new HTTPException(500, { message: 'Failed to restore tenant' });
  }
}; 