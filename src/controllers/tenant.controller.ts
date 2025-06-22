import type { Context } from 'hono';
import { TenantService } from '../services/tenant.service';
import { z } from 'zod';
import { zValidator } from '@hono/zod-validator';
import { UserService } from '../services/user.service';
import { logger } from '../utils/observability/logger';

const tenantService = new TenantService();
const userService = new UserService();

// Validation schemas
export const createTenantSchema = z.object({
  name: z.string().min(3).max(255),
  domain: z.string().min(3).max(255),
  settings: z.string().optional(),
  status: z.enum(['active', 'inactive']).optional(),
  metadata: z.record(z.any()).optional(),
  branding: z.record(z.any()).optional(),
  usageQuota: z.number().optional(),
  parentId: z.number().optional(),
  inheritSettings: z.boolean().optional(),
});

export const updateTenantSchema = z.object({
  name: z.string().min(3).max(255).optional(),
  domain: z.string().min(3).max(255).optional(),
  settings: z.string().optional(),
  status: z.enum(['active', 'inactive']).optional(),
  metadata: z.record(z.any()).optional(),
  branding: z.record(z.any()).optional(),
  usageQuota: z.number().optional(),
  parentId: z.number().optional(),
  inheritSettings: z.boolean().optional(),
});

// OpenAPI schemas
export const tenantSchema = z.object({
  id: z.number(),
  name: z.string(),
  slug: z.string(),
  plan: z.string().optional(),
  status: z.enum(['active', 'inactive', 'suspended']),
  createdAt: z.string().datetime(),
  updatedAt: z.string().datetime(),
  settings: z.record(z.any()).optional(),
  metadata: z.record(z.any()).optional(),
  parentId: z.number().nullable().optional(),
  inheritSettings: z.boolean().optional(),
  branding: z.object({
    logo: z.string().url().optional(),
    colors: z.object({
      primary: z.string().optional(),
      secondary: z.string().optional(),
    }).optional(),
  }).optional(),
});

export const tenantResponseSchema = z.object({
  success: z.boolean(),
  data: tenantSchema,
});

export const tenantsResponseSchema = z.object({
  success: z.boolean(),
  data: z.array(tenantSchema),
});

export const tenantTreeResponseSchema = z.object({
  success: z.boolean(),
  data: z.object({
    tenant: tenantSchema,
    ancestors: z.array(tenantSchema),
    descendants: z.array(tenantSchema)
  })
});

export const errorResponseSchema = z.object({
  success: z.boolean(),
  message: z.string()
});

export const successResponseSchema = z.object({
  success: z.boolean(),
  message: z.string(),
});

// Routes
/**
 * Get all tenants
 */
export async function getAllTenants(c: Context) {
  try {
    const tenants = await tenantService.getAllTenants();
    return c.json({
      success: true,
      data: tenants
    });
  } catch (error) {
    logger.error('Error getting all tenants', { error });
    return c.json({ success: false, message: 'Failed to get tenants' }, 500);
  }
}

/**
 * Get tenant by ID
 */
export async function getTenantById(c: Context) {
  try {
    const tenantId = parseInt(c.req.param('tenantId'));
    if (isNaN(tenantId)) {
      return c.json({ success: false, message: 'Invalid tenant ID' }, 400);
    }

    const tenant = await tenantService.getTenantById(tenantId);
    if (!tenant) {
      return c.json({ success: false, message: 'Tenant not found' }, 404);
    }

    return c.json({
      success: true,
      data: tenant
    });
  } catch (error) {
    logger.error('Error getting tenant by ID', { error, tenantId: c.req.param('tenantId') });
    return c.json({ success: false, message: 'Failed to get tenant' }, 500);
  }
}

/**
 * Create a new tenant
 */
export async function createTenant(c: Context) {
  try {
    const data = await c.req.json();
    
    // Validate data
    const validatedData = createTenantSchema.parse(data);
    
    // Check if parent tenant exists if parentId is provided
    if (validatedData.parentId) {
      const parentTenant = await tenantService.getTenantById(validatedData.parentId);
      if (!parentTenant) {
        return c.json({ success: false, message: 'Parent tenant not found' }, 404);
      }
    }
    
    // Create tenant
    const tenant = await tenantService.createTenant(validatedData);
    
    return c.json({
      success: true,
      data: tenant
    }, 201);
  } catch (error) {
    logger.error('Error creating tenant', { error });
    
    if (error instanceof z.ZodError) {
      return c.json({ success: false, message: 'Validation error', errors: error.errors }, 400);
    }
    
    return c.json({ success: false, message: 'Failed to create tenant' }, 500);
  }
}

/**
 * Update a tenant
 */
export async function updateTenant(c: Context) {
  try {
    const tenantId = parseInt(c.req.param('tenantId'));
    if (isNaN(tenantId)) {
      return c.json({ success: false, message: 'Invalid tenant ID' }, 400);
    }
    
    const data = await c.req.json();
    
    // Validate data
    const validatedData = updateTenantSchema.parse(data);
    
    // Check if tenant exists
    const existingTenant = await tenantService.getTenantById(tenantId);
    if (!existingTenant) {
      return c.json({ success: false, message: 'Tenant not found' }, 404);
    }
    
    // Check if parent tenant exists if parentId is provided
    if (validatedData.parentId) {
      // Prevent circular references
      if (validatedData.parentId === tenantId) {
        return c.json({ success: false, message: 'Tenant cannot be its own parent' }, 400);
      }
      
      const parentTenant = await tenantService.getTenantById(validatedData.parentId);
      if (!parentTenant) {
        return c.json({ success: false, message: 'Parent tenant not found' }, 404);
      }
      
      // Check if the new parent is not a descendant of this tenant (to prevent circular references)
      const descendants = await tenantService.getTenantDescendants(tenantId);
      if (descendants.some(descendant => descendant.id === validatedData.parentId)) {
        return c.json({ success: false, message: 'Cannot set a descendant as parent (circular reference)' }, 400);
      }
    }
    
    // Update tenant
    const updatedTenant = await tenantService.updateTenant(tenantId, validatedData);
    
    return c.json({
      success: true,
      data: updatedTenant
    });
  } catch (error) {
    logger.error('Error updating tenant', { error, tenantId: c.req.param('tenantId') });
    
    if (error instanceof z.ZodError) {
      return c.json({ success: false, message: 'Validation error', errors: error.errors }, 400);
    }
    
    return c.json({ success: false, message: 'Failed to update tenant' }, 500);
  }
}

/**
 * Delete a tenant
 */
export async function deleteTenant(c: Context) {
  try {
    const tenantId = parseInt(c.req.param('tenantId'));
    if (isNaN(tenantId)) {
      return c.json({ success: false, message: 'Invalid tenant ID' }, 400);
    }
    
    // Check if tenant exists
    const existingTenant = await tenantService.getTenantById(tenantId);
    if (!existingTenant) {
      return c.json({ success: false, message: 'Tenant not found' }, 404);
    }
    
    // Delete tenant
    await tenantService.deleteTenant(tenantId);
    
    return c.json({
      success: true,
      message: 'Tenant deleted successfully'
    });
  } catch (error) {
    logger.error('Error deleting tenant', { error, tenantId: c.req.param('tenantId') });
    
    if (error instanceof Error && error.message.includes('child tenants')) {
      return c.json({ success: false, message: error.message }, 400);
    }
    
    return c.json({ success: false, message: 'Failed to delete tenant' }, 500);
  }
}

/**
 * Get tenant hierarchy (children)
 */
export async function getTenantChildren(c: Context) {
  try {
    const tenantId = parseInt(c.req.param('tenantId'));
    if (isNaN(tenantId)) {
      return c.json({ success: false, message: 'Invalid tenant ID' }, 400);
    }
    
    // Check if tenant exists
    const existingTenant = await tenantService.getTenantById(tenantId);
    if (!existingTenant) {
      return c.json({ success: false, message: 'Tenant not found' }, 404);
    }
    
    // Get child tenants
    const children = await tenantService.getChildTenants(tenantId);
    
    return c.json({
      success: true,
      data: children
    });
  } catch (error) {
    logger.error('Error getting tenant children', { error, tenantId: c.req.param('tenantId') });
    return c.json({ success: false, message: 'Failed to get tenant children' }, 500);
  }
}

/**
 * Get tenant hierarchy (ancestors)
 */
export async function getTenantAncestors(c: Context) {
  try {
    const tenantId = parseInt(c.req.param('tenantId'));
    if (isNaN(tenantId)) {
      return c.json({ success: false, message: 'Invalid tenant ID' }, 400);
    }
    
    // Check if tenant exists
    const existingTenant = await tenantService.getTenantById(tenantId);
    if (!existingTenant) {
      return c.json({ success: false, message: 'Tenant not found' }, 404);
    }
    
    // Get tenant ancestors
    const ancestors = await tenantService.getTenantAncestors(tenantId);
    
    return c.json({
      success: true,
      data: ancestors
    });
  } catch (error) {
    logger.error('Error getting tenant ancestors', { error, tenantId: c.req.param('tenantId') });
    return c.json({ success: false, message: 'Failed to get tenant ancestors' }, 500);
  }
}

/**
 * Get tenant hierarchy (full tree)
 */
export async function getTenantTree(c: Context) {
  try {
    const tenantId = parseInt(c.req.param('tenantId'));
    if (isNaN(tenantId)) {
      return c.json({ success: false, message: 'Invalid tenant ID' }, 400);
    }
    
    // Check if tenant exists
    const existingTenant = await tenantService.getTenantById(tenantId);
    if (!existingTenant) {
      return c.json({ success: false, message: 'Tenant not found' }, 404);
    }
    
    // Get tenant ancestors
    const ancestors = await tenantService.getTenantAncestors(tenantId);
    
    // Get tenant descendants
    const descendants = await tenantService.getTenantDescendants(tenantId);
    
    return c.json({
      success: true,
      data: {
        tenant: existingTenant,
        ancestors,
        descendants
      }
    });
  } catch (error) {
    logger.error('Error getting tenant tree', { error, tenantId: c.req.param('tenantId') });
    return c.json({ success: false, message: 'Failed to get tenant tree' }, 500);
  }
}

/**
 * Get root tenants (tenants without parents)
 */
export async function getRootTenants(c: Context) {
  try {
    const rootTenants = await tenantService.getRootTenants();
    
    return c.json({
      success: true,
      data: rootTenants
    });
  } catch (error) {
    logger.error('Error getting root tenants', { error });
    return c.json({ success: false, message: 'Failed to get root tenants' }, 500);
  }
}

/**
 * Add user to tenant
 */
export async function addUserToTenant(c: Context) {
  try {
    const tenantId = parseInt(c.req.param('tenantId'));
    if (isNaN(tenantId)) {
      return c.json({ success: false, message: 'Invalid tenant ID' }, 400);
    }

    const { userId, isPrimary = false } = await c.req.json();
    
    if (!userId || isNaN(parseInt(userId))) {
      return c.json({ success: false, message: 'Invalid user ID' }, 400);
    }
    
    // Check if tenant exists
    const tenant = await tenantService.getTenantById(tenantId);
    if (!tenant) {
      return c.json({ success: false, message: 'Tenant not found' }, 404);
    }
    
    // Check if user exists
    const user = await userService.getUserById(parseInt(userId));
    if (!user) {
      return c.json({ success: false, message: 'User not found' }, 404);
    }
    
    // Add user to tenant
    const result = await userService.addUserToTenant(parseInt(userId), tenantId, isPrimary);
    
    if (result) {
      return c.json({
        success: true,
        message: `User ${userId} added to tenant ${tenantId} successfully`
      });
    } else {
      return c.json({ success: false, message: 'Failed to add user to tenant' }, 500);
    }
  } catch (error) {
    logger.error('Error adding user to tenant', { 
      error, 
      tenantId: c.req.param('tenantId')
    });
    return c.json({ success: false, message: 'Failed to add user to tenant' }, 500);
  }
}

/**
 * Remove user from tenant
 */
export async function removeUserFromTenant(c: Context) {
  try {
    const tenantId = parseInt(c.req.param('tenantId'));
    const userId = parseInt(c.req.param('userId'));
    
    if (isNaN(tenantId) || isNaN(userId)) {
      return c.json({ success: false, message: 'Invalid tenant or user ID' }, 400);
    }
    
    // Check if tenant exists
    const tenant = await tenantService.getTenantById(tenantId);
    if (!tenant) {
      return c.json({ success: false, message: 'Tenant not found' }, 404);
    }
    
    // Check if user exists
    const user = await userService.getUserById(userId);
    if (!user) {
      return c.json({ success: false, message: 'User not found' }, 404);
    }
    
    // Remove user from tenant
    const result = await userService.removeUserFromTenant(userId, tenantId);
    
    if (result) {
      return c.json({
        success: true,
        message: `User ${userId} removed from tenant ${tenantId} successfully`
      });
    } else {
      return c.json({ success: false, message: 'Failed to remove user from tenant' }, 500);
    }
  } catch (error) {
    logger.error('Error removing user from tenant', { 
      error, 
      tenantId: c.req.param('tenantId'),
      userId: c.req.param('userId')
    });
    return c.json({ success: false, message: 'Failed to remove user from tenant' }, 500);
  }
}

/**
 * Set user's primary tenant
 */
export async function setUserPrimaryTenant(c: Context) {
  try {
    const tenantId = parseInt(c.req.param('tenantId'));
    const userId = parseInt(c.req.param('userId'));
    
    if (isNaN(tenantId) || isNaN(userId)) {
      return c.json({ success: false, message: 'Invalid tenant or user ID' }, 400);
    }
    
    // Check if tenant exists
    const tenant = await tenantService.getTenantById(tenantId);
    if (!tenant) {
      return c.json({ success: false, message: 'Tenant not found' }, 404);
    }
    
    // Check if user exists
    const user = await userService.getUserById(userId);
    if (!user) {
      return c.json({ success: false, message: 'User not found' }, 404);
    }
    
    // Set primary tenant
    const result = await userService.setUserPrimaryTenant(userId, tenantId);
    
    if (result) {
      return c.json({
        success: true,
        message: `Tenant ${tenantId} set as primary for user ${userId} successfully`
      });
    } else {
      return c.json({ success: false, message: 'Failed to set primary tenant' }, 500);
    }
  } catch (error) {
    logger.error('Error setting primary tenant', { 
      error, 
      tenantId: c.req.param('tenantId'),
      userId: c.req.param('userId')
    });
    return c.json({ success: false, message: 'Failed to set primary tenant' }, 500);
  }
}
