import type { Context } from 'hono';
import { z } from 'zod';
import { HTTPException } from 'hono/http-exception';
import { TenantFeatureService } from '../services/tenant-feature.service';
import { logger } from '../utils/observability/logger';

const tenantFeatureService = new TenantFeatureService();

// Validation schemas
export const featureFlagSchema = z.object({
  enabled: z.boolean(),
  config: z.record(z.any()).optional(),
});

export const bulkFeatureFlagsSchema = z.record(
  z.union([
    z.boolean(),
    z.object({
      enabled: z.boolean(),
      config: z.record(z.any()).optional(),
    }),
  ])
);

// Response schemas
export const tenantFeatureFlagSchema = z.object({
  id: z.number(),
  tenantId: z.number(),
  featureKey: z.string(),
  enabled: z.boolean(),
  config: z.record(z.any()),
  createdAt: z.string().datetime().nullable(),
  updatedAt: z.string().datetime().nullable(),
});

export const tenantFeatureFlagsResponseSchema = z.object({
  success: z.boolean(),
  data: z.array(tenantFeatureFlagSchema),
});

export const tenantFeatureFlagResponseSchema = z.object({
  success: z.boolean(),
  data: tenantFeatureFlagSchema,
});

export const errorResponseSchema = z.object({
  success: z.boolean(),
  message: z.string(),
});

/**
 * Get all feature flags for a tenant
 */
export async function getAllTenantFeatures(c: Context) {
  try {
    const tenantId = parseInt(c.req.param('tenantId'));
    
    // Check if user has access to this tenant
    const user = c.get('user');
    if (!user.tenantIds.includes(tenantId)) {
      return c.json({
        success: false,
        message: 'You do not have access to this tenant',
      }, 403);
    }
    
    const featureFlags = await tenantFeatureService.getTenantFeatureFlags(tenantId);
    
    return c.json({
      success: true,
      data: featureFlags,
    });
  } catch (error) {
    logger.error('Error getting tenant feature flags', {
      error: error instanceof Error ? error.message : 'Unknown error',
      stack: error instanceof Error ? error.stack : undefined,
    });
    
    throw new HTTPException(500, { message: 'Failed to get feature flags' });
  }
}

/**
 * Check if a feature is enabled
 */
export async function checkFeatureEnabled(c: Context) {
  try {
    const tenantId = parseInt(c.req.param('tenantId'));
    const featureKey = c.req.param('featureKey');
    
    // Check if user has access to this tenant
    const user = c.get('user');
    if (!user.tenantIds.includes(tenantId)) {
      return c.json({
        success: false,
        message: 'You do not have access to this tenant',
      }, 403);
    }
    
    const enabled = await tenantFeatureService.isFeatureEnabled(tenantId, featureKey);
    const config = await tenantFeatureService.getFeatureConfig(tenantId, featureKey);
    
    return c.json({
      success: true,
      enabled,
      config,
    });
  } catch (error) {
    logger.error('Error checking if feature is enabled', {
      error: error instanceof Error ? error.message : 'Unknown error',
      stack: error instanceof Error ? error.stack : undefined,
    });
    
    throw new HTTPException(500, { message: 'Failed to check feature status' });
  }
}

/**
 * Set feature flag
 */
export async function setFeatureFlag(c: Context) {
  try {
    const tenantId = parseInt(c.req.param('tenantId'));
    const featureKey = c.req.param('featureKey');
    const data = await c.req.json();
    
    // Check if user has access to this tenant
    const user = c.get('user');
    if (!user.tenantIds.includes(tenantId)) {
      return c.json({
        success: false,
        message: 'You do not have access to this tenant',
      }, 403);
    }
    
    // Validate request data
    const validationResult = featureFlagSchema.safeParse(data);
    if (!validationResult.success) {
      return c.json({
        success: false,
        message: 'Invalid input',
        errors: validationResult.error.errors,
      }, 400);
    }
    
    const { enabled, config = {} } = validationResult.data;
    
    const featureFlag = await tenantFeatureService.setFeatureFlag(
      tenantId,
      featureKey,
      enabled,
      config
    );
    
    return c.json({
      success: true,
      data: featureFlag,
    });
  } catch (error) {
    logger.error('Error setting feature flag', {
      error: error instanceof Error ? error.message : 'Unknown error',
      stack: error instanceof Error ? error.stack : undefined,
    });
    
    throw new HTTPException(500, { message: 'Failed to set feature flag' });
  }
}

/**
 * Delete feature flag
 */
export async function deleteFeatureFlag(c: Context) {
  try {
    const tenantId = parseInt(c.req.param('tenantId'));
    const featureKey = c.req.param('featureKey');
    
    // Check if user has access to this tenant
    const user = c.get('user');
    if (!user.tenantIds.includes(tenantId)) {
      return c.json({
        success: false,
        message: 'You do not have access to this tenant',
      }, 403);
    }
    
    await tenantFeatureService.deleteFeatureFlag(tenantId, featureKey);
    
    return c.json({
      success: true,
      message: 'Feature flag deleted successfully',
    });
  } catch (error) {
    logger.error('Error deleting feature flag', {
      error: error instanceof Error ? error.message : 'Unknown error',
      stack: error instanceof Error ? error.stack : undefined,
    });
    
    throw new HTTPException(500, { message: 'Failed to delete feature flag' });
  }
}

/**
 * Set bulk feature flags
 */
export async function setBulkFeatureFlags(c: Context) {
  try {
    const tenantId = parseInt(c.req.param('tenantId'));
    const data = await c.req.json();
    
    // Check if user has access to this tenant
    const user = c.get('user');
    if (!user.tenantIds.includes(tenantId)) {
      return c.json({
        success: false,
        message: 'You do not have access to this tenant',
      }, 403);
    }
    
    // Validate request data
    const validationResult = bulkFeatureFlagsSchema.safeParse(data);
    if (!validationResult.success) {
      return c.json({
        success: false,
        message: 'Invalid input',
        errors: validationResult.error.errors,
      }, 400);
    }
    
    const featureFlags = validationResult.data;
    
    const result = await tenantFeatureService.setBulkFeatureFlags(tenantId, featureFlags);
    
    return c.json({
      success: true,
      data: result,
    });
  } catch (error) {
    logger.error('Error setting bulk feature flags', {
      error: error instanceof Error ? error.message : 'Unknown error',
      stack: error instanceof Error ? error.stack : undefined,
    });
    
    throw new HTTPException(500, { message: 'Failed to set bulk feature flags' });
  }
} 