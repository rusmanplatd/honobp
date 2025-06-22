import { db } from '../db';
import { tenantFeatureFlags } from '../db/schema';
import { eq, and } from 'drizzle-orm';
import { logger } from '../utils/observability/logger';

export interface TenantFeatureFlag {
  id: number;
  tenantId: number;
  featureKey: string;
  enabled: boolean;
  config: Record<string, any>;
  createdAt: Date | null;
  updatedAt: Date | null;
}

export class TenantFeatureService {
  /**
   * Get all feature flags for a tenant
   */
  async getTenantFeatureFlags(tenantId: number): Promise<TenantFeatureFlag[]> {
    try {
      const featureFlags = await db
        .select()
        .from(tenantFeatureFlags)
        .where(eq(tenantFeatureFlags.tenantId, tenantId));
      
      return featureFlags.map(flag => ({
        id: flag.id,
        tenantId: flag.tenantId,
        featureKey: flag.featureKey,
        enabled: flag.enabled,
        config: flag.config || {},
        createdAt: flag.createdAt,
        updatedAt: flag.updatedAt
      }));
    } catch (error) {
      logger.error('Error getting tenant feature flags', {
        error: error instanceof Error ? error.message : 'Unknown error',
        stack: error instanceof Error ? error.stack : undefined,
        tenantId
      });
      return [];
    }
  }
  
  /**
   * Check if a feature is enabled for a tenant
   */
  async isFeatureEnabled(tenantId: number, featureKey: string): Promise<boolean> {
    try {
      const featureFlag = await db
        .select()
        .from(tenantFeatureFlags)
        .where(
          and(
            eq(tenantFeatureFlags.tenantId, tenantId),
            eq(tenantFeatureFlags.featureKey, featureKey)
          )
        )
        .limit(1);
      
      if (featureFlag.length === 0) {
        return false; // Feature not found, default to disabled
      }
      
      return featureFlag[0]?.enabled ?? false;
    } catch (error) {
      logger.error('Error checking if feature is enabled', {
        error: error instanceof Error ? error.message : 'Unknown error',
        stack: error instanceof Error ? error.stack : undefined,
        tenantId,
        featureKey
      });
      return false;
    }
  }
  
  /**
   * Get feature configuration
   */
  async getFeatureConfig(
    tenantId: number, 
    featureKey: string
  ): Promise<Record<string, any> | null> {
    try {
      const featureFlag = await db
        .select()
        .from(tenantFeatureFlags)
        .where(
          and(
            eq(tenantFeatureFlags.tenantId, tenantId),
            eq(tenantFeatureFlags.featureKey, featureKey)
          )
        )
        .limit(1);
      
      if (featureFlag.length === 0) {
        return null;
      }
      
      return featureFlag[0]?.config || {};
    } catch (error) {
      logger.error('Error getting feature configuration', {
        error: error instanceof Error ? error.message : 'Unknown error',
        stack: error instanceof Error ? error.stack : undefined,
        tenantId,
        featureKey
      });
      return null;
    }
  }
  
  /**
   * Set feature flag
   */
  async setFeatureFlag(
    tenantId: number, 
    featureKey: string, 
    enabled: boolean,
    config: Record<string, any> = {}
  ): Promise<TenantFeatureFlag | null> {
    try {
      // Check if feature flag exists
      const existingFlag = await db
        .select()
        .from(tenantFeatureFlags)
        .where(
          and(
            eq(tenantFeatureFlags.tenantId, tenantId),
            eq(tenantFeatureFlags.featureKey, featureKey)
          )
        )
        .limit(1);
      
      if (existingFlag.length === 0) {
        // Create new feature flag
        const [featureFlag] = await db
          .insert(tenantFeatureFlags)
          .values({
            tenantId,
            featureKey,
            enabled,
            config,
            updatedAt: new Date()
          })
          .returning();
        
        if (!featureFlag) return null;
        
        return {
          id: featureFlag.id,
          tenantId: featureFlag.tenantId,
          featureKey: featureFlag.featureKey,
          enabled: featureFlag.enabled,
          config: featureFlag.config || {},
          createdAt: featureFlag.createdAt,
          updatedAt: featureFlag.updatedAt
        };
      }
      
      // Update existing feature flag
      const [updatedFlag] = await db
        .update(tenantFeatureFlags)
        .set({
          enabled,
          config,
          updatedAt: new Date()
        })
        .where(
          and(
            eq(tenantFeatureFlags.tenantId, tenantId),
            eq(tenantFeatureFlags.featureKey, featureKey)
          )
        )
        .returning();
      
      if (!updatedFlag) return null;
      
      return {
        id: updatedFlag.id,
        tenantId: updatedFlag.tenantId,
        featureKey: updatedFlag.featureKey,
        enabled: updatedFlag.enabled,
        config: updatedFlag.config || {},
        createdAt: updatedFlag.createdAt,
        updatedAt: updatedFlag.updatedAt
      };
    } catch (error) {
      logger.error('Error setting feature flag', {
        error: error instanceof Error ? error.message : 'Unknown error',
        stack: error instanceof Error ? error.stack : undefined,
        tenantId,
        featureKey,
        enabled
      });
      return null;
    }
  }
  
  /**
   * Delete feature flag
   */
  async deleteFeatureFlag(tenantId: number, featureKey: string): Promise<boolean> {
    try {
      await db
        .delete(tenantFeatureFlags)
        .where(
          and(
            eq(tenantFeatureFlags.tenantId, tenantId),
            eq(tenantFeatureFlags.featureKey, featureKey)
          )
        );
      
      return true;
    } catch (error) {
      logger.error('Error deleting feature flag', {
        error: error instanceof Error ? error.message : 'Unknown error',
        stack: error instanceof Error ? error.stack : undefined,
        tenantId,
        featureKey
      });
      return false;
    }
  }
  
  /**
   * Bulk set feature flags
   */
  async bulkSetFeatureFlags(
    tenantId: number, 
    features: Record<string, boolean | { enabled: boolean, config?: Record<string, any> }>
  ): Promise<boolean> {
    try {
      // Process each feature
      const promises = Object.entries(features).map(([featureKey, value]) => {
        const enabled = typeof value === 'boolean' ? value : value.enabled;
        const config = typeof value === 'boolean' ? {} : (value.config || {});
        
        return this.setFeatureFlag(tenantId, featureKey, enabled, config);
      });
      
      await Promise.all(promises);
      return true;
    } catch (error) {
      logger.error('Error bulk setting feature flags', {
        error: error instanceof Error ? error.message : 'Unknown error',
        stack: error instanceof Error ? error.stack : undefined,
        tenantId
      });
      return false;
    }
  }
  
  /**
   * Copy feature flags from one tenant to another
   */
  async copyFeatureFlags(sourceTenantId: number, targetTenantId: number): Promise<boolean> {
    try {
      // Get source tenant's feature flags
      const sourceFlags = await this.getTenantFeatureFlags(sourceTenantId);
      
      if (sourceFlags.length === 0) {
        return true; // No flags to copy
      }
      
      // Insert flags for target tenant
      const promises = sourceFlags.map(flag => 
        this.setFeatureFlag(
          targetTenantId, 
          flag.featureKey, 
          flag.enabled, 
          flag.config
        )
      );
      
      await Promise.all(promises);
      return true;
    } catch (error) {
      logger.error('Error copying feature flags', {
        error: error instanceof Error ? error.message : 'Unknown error',
        stack: error instanceof Error ? error.stack : undefined,
        sourceTenantId,
        targetTenantId
      });
      return false;
    }
  }
} 