import type { Context } from 'hono';
import { TenantService } from '../services/tenant.service';
import { z } from 'zod';
import { zValidator } from '@hono/zod-validator';
import { OpenAPIHono, createRoute } from '@hono/zod-openapi';
import { UserService } from '../services/user.service';
import { logger } from '../utils/observability/logger';

const tenantService = new TenantService();
const userService = new UserService();

// Validation schemas
const createTenantSchema = z.object({
  name: z.string().min(3).max(255),
  domain: z.string().min(3).max(255),
  settings: z.string().optional(),
  status: z.enum(['active', 'inactive']).optional(),
  metadata: z.record(z.any()).optional(),
  branding: z.record(z.any()).optional(),
  usageQuota: z.number().optional(),
});

const updateTenantSchema = z.object({
  name: z.string().min(3).max(255).optional(),
  domain: z.string().min(3).max(255).optional(),
  settings: z.string().optional(),
  status: z.enum(['active', 'inactive']).optional(),
  metadata: z.record(z.any()).optional(),
  branding: z.record(z.any()).optional(),
  usageQuota: z.number().optional(),
});

// OpenAPI schemas
const tenantSchema = z.object({
  id: z.number(),
  name: z.string(),
  domain: z.string(),
  settings: z.string(),
  status: z.string(),
  metadata: z.record(z.any()),
  branding: z.record(z.any()),
  usageQuota: z.number().nullable(),
  usageCount: z.number(),
  lastActivityAt: z.string().datetime(),
  createdAt: z.string().datetime(),
  updatedAt: z.string().datetime(),
});

const tenantResponseSchema = z.object({
  success: z.boolean(),
  data: tenantSchema,
});

const tenantsResponseSchema = z.object({
  success: z.boolean(),
  data: z.array(tenantSchema),
});

const successResponseSchema = z.object({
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
