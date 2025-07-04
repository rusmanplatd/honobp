import { db } from "../db";
import { tenantFeatureFlags, tenants } from "../db/schema";
import { eq, and, isNull } from "drizzle-orm";
import { logger } from "../utils/observability";
import * as tenantService from "./tenant.service";

export interface TenantFeatureFlag {
  id: string;
  tenantId: string;
  featureKey: string;
  enabled: boolean;
  config: Record<string, any>;
  inherited?: boolean;
  createdAt: Date;
  updatedAt: Date;
}

export class TenantFeatureService {
  /**
   * Get all feature flags for a tenant
   */
  async getTenantFeatureFlags(
    tenantId: string,
    includeInherited = true,
  ): Promise<TenantFeatureFlag[]> {
    try {
      // Get direct tenant feature flags
      const featureFlags = await db
        .select()
        .from(tenantFeatureFlags)
        .where(eq(tenantFeatureFlags.tenantId, tenantId));

      // Convert to map for easier lookup and merging
      const featureFlagsMap = new Map(
        featureFlags.map((flag) => [flag.featureKey, flag]),
      );

      // If includeInherited is true, get inherited feature flags from parent tenants
      if (includeInherited) {
        // Get tenant to check if it has a parent and inherits settings
        const tenant = await tenantService.getTenantById(tenantId);

        if (tenant && tenant.parentId && tenant.inheritSettings) {
          // Get parent tenant's feature flags (recursively including its inherited flags)
          const parentFeatureFlags = await this.getTenantFeatureFlags(
            tenant.parentId,
            true,
          );

          // Merge parent flags with tenant flags (tenant flags take precedence)
          for (const parentFlag of parentFeatureFlags) {
            if (!featureFlagsMap.has(parentFlag.featureKey)) {
              featureFlagsMap.set(parentFlag.featureKey, {
                ...parentFlag,
                tenantId,
                inherited: true,
              });
            }
          }
        }
      }

      return Array.from(featureFlagsMap.values());
    } catch (error) {
      logger.error("Error getting tenant feature flags", {
        error: error instanceof Error ? error.message : "Unknown error",
        tenantId,
      });
      return [];
    }
  }

  /**
   * Get a specific feature flag for a tenant
   */
  async getTenantFeatureFlag(
    tenantId: string,
    featureKey: string,
    includeInherited = true,
  ): Promise<TenantFeatureFlag | null> {
    try {
      // Try to get direct tenant feature flag
      const featureFlag = await db
        .select()
        .from(tenantFeatureFlags)
        .where(
          and(
            eq(tenantFeatureFlags.tenantId, tenantId),
            eq(tenantFeatureFlags.featureKey, featureKey),
          ),
        )
        .limit(1)
        .then((rows) => rows[0] || null);

      // If feature flag exists or we don't want inherited flags, return it
      if (featureFlag || !includeInherited) {
        return featureFlag;
      }

      // Get tenant to check if it has a parent and inherits settings
      const tenant = await tenantService.getTenantById(tenantId);

      if (tenant && tenant.parentId && tenant.inheritSettings) {
        // Get parent tenant's feature flag
        const parentFeatureFlag: TenantFeatureFlag | null =
          await this.getTenantFeatureFlag(tenant.parentId, featureKey, true);

        if (parentFeatureFlag) {
          // Return parent flag but mark it as for this tenant and inherited
          return {
            ...parentFeatureFlag,
            tenantId,
            inherited: true,
          };
        }
      }

      return null;
    } catch (error) {
      logger.error("Error getting tenant feature flag", {
        error: error instanceof Error ? error.message : "Unknown error",
        tenantId,
        featureKey,
      });
      return null;
    }
  }

  /**
   * Check if a feature is enabled for a tenant
   */
  async isFeatureEnabled(
    tenantId: string,
    featureKey: string,
    defaultValue = false,
  ): Promise<boolean> {
    try {
      const featureFlag = await this.getTenantFeatureFlag(
        tenantId,
        featureKey,
        true,
      );

      if (!featureFlag) {
        return defaultValue;
      }

      return featureFlag.enabled;
    } catch (error) {
      logger.error("Error checking if feature is enabled", {
        error: error instanceof Error ? error.message : "Unknown error",
        tenantId,
        featureKey,
      });
      return defaultValue;
    }
  }

  /**
   * Get feature configuration for a tenant
   */
  async getFeatureConfig(
    tenantId: string,
    featureKey: string,
  ): Promise<Record<string, any>> {
    try {
      const featureFlag = await this.getTenantFeatureFlag(
        tenantId,
        featureKey,
        true,
      );

      if (!featureFlag) {
        return {};
      }

      return featureFlag.config || {};
    } catch (error) {
      logger.error("Error getting feature config", {
        error: error instanceof Error ? error.message : "Unknown error",
        tenantId,
        featureKey,
      });
      return {};
    }
  }

  /**
   * Set a feature flag for a tenant
   */
  async setFeatureFlag(
    tenantId: string,
    featureKey: string,
    enabled: boolean,
    config = {},
  ): Promise<TenantFeatureFlag | null> {
    try {
      // Check if feature flag already exists
      const existingFlag = await db
        .select()
        .from(tenantFeatureFlags)
        .where(
          and(
            eq(tenantFeatureFlags.tenantId, tenantId),
            eq(tenantFeatureFlags.featureKey, featureKey),
          ),
        )
        .limit(1)
        .then((rows) => rows[0] || null);

      if (existingFlag) {
        // Update existing flag
        const [updatedFlag] = await db
          .update(tenantFeatureFlags)
          .set({
            enabled,
            config,
            updatedAt: new Date(),
          })
          .where(eq(tenantFeatureFlags.id, existingFlag.id))
          .returning();

        return updatedFlag;
      } else {
        // Create new flag
        const [newFlag] = await db
          .insert(tenantFeatureFlags)
          .values({
            tenantId,
            featureKey,
            enabled,
            config,
          })
          .returning();

        return newFlag;
      }
    } catch (error) {
      logger.error("Error setting feature flag", {
        error: error instanceof Error ? error.message : "Unknown error",
        tenantId,
        featureKey,
      });
      return null;
    }
  }

  /**
   * Delete a feature flag for a tenant
   */
  async deleteFeatureFlag(
    tenantId: string,
    featureKey: string,
  ): Promise<boolean> {
    try {
      await db
        .delete(tenantFeatureFlags)
        .where(
          and(
            eq(tenantFeatureFlags.tenantId, tenantId),
            eq(tenantFeatureFlags.featureKey, featureKey),
          ),
        );

      return true;
    } catch (error) {
      logger.error("Error deleting feature flag", {
        error: error instanceof Error ? error.message : "Unknown error",
        tenantId,
        featureKey,
      });
      return false;
    }
  }

  /**
   * Bulk set feature flags for a tenant
   */
  async bulkSetFeatureFlags(
    tenantId: string,
    flags: Record<
      string,
      boolean | { enabled: boolean; config?: Record<string, any> }
    >,
  ): Promise<TenantFeatureFlag[]> {
    try {
      const results: TenantFeatureFlag[] = [];

      for (const [featureKey, value] of Object.entries(flags)) {
        let enabled: boolean;
        let config = {};

        if (typeof value === "boolean") {
          enabled = value;
        } else {
          enabled = value.enabled;
          config = value.config || {};
        }

        const flag = await this.setFeatureFlag(
          tenantId,
          featureKey,
          enabled,
          config,
        );
        if (flag) {
          results.push(flag);
        }
      }

      return results;
    } catch (error) {
      logger.error("Error bulk setting feature flags", {
        error: error instanceof Error ? error.message : "Unknown error",
        tenantId,
      });
      return [];
    }
  }

  /**
   * Get features that are overridden from parent
   */
  async getOverriddenFeatures(tenantId: string): Promise<any[]> {
    try {
      // Get tenant to check if it has a parent
      const tenant = await tenantService.getTenantById(tenantId);

      if (!tenant || !tenant.parentId) {
        return [];
      }

      // Get direct tenant feature flags
      const tenantFlags = await db
        .select()
        .from(tenantFeatureFlags)
        .where(eq(tenantFeatureFlags.tenantId, tenantId));

      // Get parent tenant's feature flags
      const parentFlags = await db
        .select()
        .from(tenantFeatureFlags)
        .where(eq(tenantFeatureFlags.tenantId, tenant.parentId));

      // Convert parent flags to map for easier lookup
      const parentFlagsMap = new Map(
        parentFlags.map((flag) => [flag.featureKey, flag]),
      );

      // Find overridden flags (flags that exist in both tenant and parent)
      const overriddenFlags = tenantFlags.filter((flag) =>
        parentFlagsMap.has(flag.featureKey),
      );

      // Add comparison with parent flag
      return overriddenFlags.map((flag) => {
        const parentFlag = parentFlagsMap.get(flag.featureKey);
        return {
          ...flag,
          parentFlag,
          isDifferent:
            flag.enabled !== parentFlag?.enabled ||
            JSON.stringify(flag.config) !== JSON.stringify(parentFlag?.config),
        };
      });
    } catch (error) {
      logger.error("Error getting overridden features", {
        error: error instanceof Error ? error.message : "Unknown error",
        tenantId,
      });
      return [];
    }
  }

  /**
   * Reset feature flag to inherit from parent
   */
  async resetFeatureFlag(
    tenantId: string,
    featureKey: string,
  ): Promise<TenantFeatureFlag | null> {
    try {
      // Delete the feature flag to allow inheritance from parent
      await this.deleteFeatureFlag(tenantId, featureKey);

      // Return the inherited flag if available
      return await this.getTenantFeatureFlag(tenantId, featureKey, true);
    } catch (error) {
      logger.error("Error resetting feature flag", {
        error: error instanceof Error ? error.message : "Unknown error",
        tenantId,
        featureKey,
      });
      return null;
    }
  }

  /**
   * Propagate feature flag to child tenants
   */
  async propagateFeatureFlag(
    tenantId: string,
    featureKey: string,
    force = false,
  ): Promise<boolean> {
    try {
      // Get the feature flag
      const featureFlag = await this.getTenantFeatureFlag(
        tenantId,
        featureKey,
        false,
      );

      if (!featureFlag) {
        return false;
      }

      // Get child tenants
      const childTenants = await tenantService.getChildTenants(tenantId);

      // Propagate to each child tenant
      for (const childTenant of childTenants) {
        // Skip tenants that don't inherit settings unless force is true
        if (!childTenant.inheritSettings && !force) {
          continue;
        }

        // Set feature flag for child tenant
        await this.setFeatureFlag(
          childTenant.id,
          featureKey,
          featureFlag.enabled,
          featureFlag.config,
        );

        // Recursively propagate to grandchildren
        await this.propagateFeatureFlag(childTenant.id, featureKey, force);
      }

      return true;
    } catch (error) {
      logger.error("Error propagating feature flag", {
        error: error instanceof Error ? error.message : "Unknown error",
        tenantId,
        featureKey,
      });
      return false;
    }
  }

  /**
   * Set multiple feature flags for a tenant at once
   */
  async setBulkFeatureFlags(
    tenantId: string,
    featureFlags: Record<
      string,
      boolean | { enabled: boolean; config?: Record<string, any> }
    >,
  ): Promise<TenantFeatureFlag[]> {
    try {
      // This is an alias for bulkSetFeatureFlags to maintain consistent naming with the controller
      return this.bulkSetFeatureFlags(tenantId, featureFlags);
    } catch (error) {
      logger.error("Error setting bulk feature flags", {
        error: error instanceof Error ? error.message : "Unknown error",
        tenantId,
      });
      return [];
    }
  }
}
