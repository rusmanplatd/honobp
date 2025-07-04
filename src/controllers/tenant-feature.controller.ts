import type { Context } from "hono";
import { TenantFeatureService } from "../services/tenant-feature.service";
import { logger } from "../utils/observability/logger";
import { validateRequestAndThrow } from "../utils/validator";
import {
  successResponse,
  errorResponse,
  handleControllerError,
} from "../utils/responseUtils";
import {
  featureFlagSchema,
  bulkFeatureFlagsSchema,
  tenantFeatureFlagSchema,
  tenantFeatureFlagsResponseSchema,
  tenantFeatureFlagResponseSchema,
  errorResponseSchema,
} from "../schemas/tenant-feature.schema";

const tenantFeatureService = new TenantFeatureService();

/**
 * Get all feature flags for a tenant
 */
export async function getAllTenantFeatures(c: Context) {
  try {
    const tenantId = parseInt(c.req.param("tenantId"));

    // Check if user has access to this tenant
    const user = c.get("user");
    if (!user.tenantIds.includes(tenantId.toString())) {
      return errorResponse(c, "You do not have access to this tenant", 403);
    }

    const featureFlags = await tenantFeatureService.getTenantFeatureFlags(
      tenantId.toString(),
    );

    return successResponse(c, featureFlags);
  } catch (error) {
    return handleControllerError(c, error, "tenant feature flags");
  }
}

/**
 * Check if a feature is enabled
 */
export async function checkFeatureEnabled(c: Context) {
  try {
    const tenantId = parseInt(c.req.param("tenantId"));
    const featureKey = c.req.param("featureKey");

    // Check if user has access to this tenant
    const user = c.get("user");
    if (!user.tenantIds.includes(tenantId.toString())) {
      return errorResponse(c, "You do not have access to this tenant", 403);
    }

    const enabled = await tenantFeatureService.isFeatureEnabled(
      tenantId.toString(),
      featureKey,
    );
    const config = await tenantFeatureService.getFeatureConfig(
      tenantId.toString(),
      featureKey,
    );

    return successResponse(c, { enabled, config });
  } catch (error) {
    return handleControllerError(c, error, "feature status check");
  }
}

/**
 * Set feature flag
 */
export async function setFeatureFlag(c: Context) {
  try {
    const tenantId = parseInt(c.req.param("tenantId"));
    const featureKey = c.req.param("featureKey");

    // Check if user has access to this tenant
    const user = c.get("user");
    if (!user.tenantIds.includes(tenantId.toString())) {
      return errorResponse(c, "You do not have access to this tenant", 403);
    }

    // Validate request data
    const { enabled, config = {} } = await validateRequestAndThrow(
      c,
      featureFlagSchema,
    );

    const featureFlag = await tenantFeatureService.setFeatureFlag(
      tenantId.toString(),
      featureKey,
      enabled,
      config,
    );

    return successResponse(c, featureFlag);
  } catch (error) {
    return handleControllerError(c, error, "feature flag update");
  }
}

/**
 * Delete feature flag
 */
export async function deleteFeatureFlag(c: Context) {
  try {
    const tenantId = parseInt(c.req.param("tenantId"));
    const featureKey = c.req.param("featureKey");

    // Check if user has access to this tenant
    const user = c.get("user");
    if (!user.tenantIds.includes(tenantId.toString())) {
      return errorResponse(c, "You do not have access to this tenant", 403);
    }

    await tenantFeatureService.deleteFeatureFlag(
      tenantId.toString(),
      featureKey,
    );

    return successResponse(c, { message: "Feature flag deleted successfully" });
  } catch (error) {
    return handleControllerError(c, error, "feature flag deletion");
  }
}

/**
 * Set bulk feature flags
 */
export async function setBulkFeatureFlags(c: Context) {
  try {
    const tenantId = c.req.param("tenantId");

    // Check if user has access to this tenant
    const user = c.get("user");
    if (!user.tenantIds.includes(tenantId)) {
      return errorResponse(c, "You do not have access to this tenant", 403);
    }

    // Validate request data
    const featureFlags = await validateRequestAndThrow(
      c,
      bulkFeatureFlagsSchema,
    );

    const result = await tenantFeatureService.setBulkFeatureFlags(
      tenantId,
      featureFlags,
    );

    return successResponse(c, result);
  } catch (error) {
    return handleControllerError(c, error, "bulk feature flags");
  }
}
