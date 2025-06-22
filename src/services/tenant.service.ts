import { db } from '../db';
import { tenants, tenantRoleTemplates, roles, rolePermissions, permissions } from '../db/schema';
import { eq, and, ne, sql } from 'drizzle-orm';
import type { NewTenant, NewTenantRoleTemplate } from '../db/schema';
import { logger } from '../utils/observability';

// Simple in-memory cache
const tenantCache = new Map<number, any>();
const domainCache = new Map<string, any>();
const CACHE_TTL = 5 * 60 * 1000; // 5 minutes

export class TenantService {
  /**
   * Get all tenants
   */
  async getAllTenants(includeInactive = false) {
    if (includeInactive) {
      return await db.select().from(tenants);
    }
    return await db.select().from(tenants).where(eq(tenants.status, 'active'));
  }

  /**
   * Get tenant by ID
   */
  async getTenantById(id: number) {
    // Check cache first
    const cachedTenant = tenantCache.get(id);
    if (cachedTenant && cachedTenant.expiresAt > Date.now()) {
      return cachedTenant.data;
    }
    
    const result = await db.select().from(tenants).where(eq(tenants.id, id));
    const tenant = result[0] || null;
    
    // Update cache
    if (tenant) {
      tenantCache.set(id, {
        data: tenant,
        expiresAt: Date.now() + CACHE_TTL
      });
    }
    
    return tenant;
  }

  /**
   * Get tenant by domain
   */
  async getTenantByDomain(domain: string) {
    // Check cache first
    const cachedTenant = domainCache.get(domain);
    if (cachedTenant && cachedTenant.expiresAt > Date.now()) {
      return cachedTenant.data;
    }
    
    const result = await db.select().from(tenants).where(
      and(
        eq(tenants.domain, domain),
        eq(tenants.status, 'active')
      )
    );
    const tenant = result[0] || null;
    
    // Update cache
    if (tenant) {
      domainCache.set(domain, {
        data: tenant,
        expiresAt: Date.now() + CACHE_TTL
      });
    }
    
    return tenant;
  }

  /**
   * Get tenant by name
   */
  async getTenantByName(name: string) {
    const result = await db.select().from(tenants).where(
      and(
        eq(tenants.name, name),
        eq(tenants.status, 'active')
      )
    );
    return result[0] || null;
  }

  /**
   * Create a new tenant
   */
  async createTenant(data: NewTenant) {
    const result = await db.insert(tenants).values(data).returning();
    const tenant = result[0];
    
    // Apply default role templates if tenant was created successfully
    if (tenant) {
      await this.applyDefaultRoleTemplates(tenant.id);
    }
    
    return tenant;
  }

  /**
   * Update a tenant
   */
  async updateTenant(id: number, data: Partial<NewTenant>) {
    const result = await db.update(tenants)
      .set({
        ...data,
        updatedAt: new Date(),
      })
      .where(eq(tenants.id, id))
      .returning();
    
    // Invalidate cache
    tenantCache.delete(id);
    // Also clear domain cache if domain was updated
    if (data.domain) {
      // Clear all domain cache as we don't know the previous domain
      domainCache.clear();
    }
    
    return result[0] || null;
  }

  /**
   * Delete a tenant
   */
  async deleteTenant(id: number) {
    // Get tenant first to clear domain cache
    const tenant = await this.getTenantById(id);
    
    const result = await db.delete(tenants)
      .where(eq(tenants.id, id))
      .returning();
    
    // Invalidate cache
    tenantCache.delete(id);
    if (tenant) {
      domainCache.delete(tenant.domain);
    }
    
    return result[0] || null;
  }

  /**
   * Get tenant settings
   */
  async getTenantSettings(id: number) {
    const tenant = await this.getTenantById(id);
    if (!tenant) return null;
    
    try {
      return JSON.parse(tenant.settings || '{}');
    } catch (error) {
      return {};
    }
  }

  /**
   * Update tenant settings
   */
  async updateTenantSettings(id: number, settings: Record<string, any>) {
    const tenant = await this.getTenantById(id);
    if (!tenant) return null;
    
    const updatedSettings = JSON.stringify(settings);
    
    const result = await db.update(tenants)
      .set({
        settings: updatedSettings,
        updatedAt: new Date(),
      })
      .where(eq(tenants.id, id))
      .returning();
    
    // Invalidate cache
    tenantCache.delete(id);
    
    return result[0] || null;
  }
  
  /**
   * Get tenant metadata
   */
  async getTenantMetadata(id: number) {
    const tenant = await this.getTenantById(id);
    if (!tenant) return null;
    
    return tenant.metadata || {};
  }
  
  /**
   * Update tenant metadata
   */
  async updateTenantMetadata(id: number, metadata: Record<string, any>) {
    const tenant = await this.getTenantById(id);
    if (!tenant) return null;
    
    const result = await db.update(tenants)
      .set({
        metadata,
        updatedAt: new Date(),
      })
      .where(eq(tenants.id, id))
      .returning();
    
    // Invalidate cache
    tenantCache.delete(id);
    
    return result[0] || null;
  }
  
  /**
   * Get tenant branding
   */
  async getTenantBranding(id: number) {
    const tenant = await this.getTenantById(id);
    if (!tenant) return null;
    
    return tenant.branding || {};
  }
  
  /**
   * Update tenant branding
   */
  async updateTenantBranding(id: number, branding: Record<string, any>) {
    const tenant = await this.getTenantById(id);
    if (!tenant) return null;
    
    const result = await db.update(tenants)
      .set({
        branding,
        updatedAt: new Date(),
      })
      .where(eq(tenants.id, id))
      .returning();
    
    // Invalidate cache
    tenantCache.delete(id);
    
    return result[0] || null;
  }
  
  /**
   * Track tenant usage
   */
  async trackTenantUsage(id: number, count = 1, metadata?: { duration?: number; path?: string; method?: string }) {
    await db.update(tenants)
      .set({
        usageCount: sql`${tenants.usageCount} + ${count}`,
        lastActivityAt: new Date(),
      })
      .where(eq(tenants.id, id));
    
    // Invalidate cache
    tenantCache.delete(id);
    
    // Here you could also log detailed usage metrics to another system
    // or store detailed usage in another table if needed
    if (metadata) {
      // Example: could log to a usage_logs table or send to metrics system
      // This is just a placeholder for future implementation
    }
  }
  
  /**
   * Get tenant usage
   */
  async getTenantUsage(id: number) {
    const tenant = await this.getTenantById(id);
    if (!tenant) return null;
    
    return {
      usageCount: tenant.usageCount || 0,
      usageQuota: tenant.usageQuota,
      lastActivityAt: tenant.lastActivityAt,
    };
  }
  
  /**
   * Update tenant usage quota
   */
  async updateTenantUsageQuota(id: number, quota: number | null) {
    const tenant = await this.getTenantById(id);
    if (!tenant) return null;
    
    const result = await db.update(tenants)
      .set({
        usageQuota: quota,
        updatedAt: new Date(),
      })
      .where(eq(tenants.id, id))
      .returning();
    
    // Invalidate cache
    tenantCache.delete(id);
    
    return result[0] || null;
  }
  
  /**
   * Reset tenant usage count
   */
  async resetTenantUsage(id: number) {
    const tenant = await this.getTenantById(id);
    if (!tenant) return null;
    
    const result = await db.update(tenants)
      .set({
        usageCount: 0,
        updatedAt: new Date(),
      })
      .where(eq(tenants.id, id))
      .returning();
    
    // Invalidate cache
    tenantCache.delete(id);
    
    return result[0] || null;
  }
  
  /**
   * Activate a tenant
   */
  async activateTenant(id: number) {
    const result = await db.update(tenants)
      .set({
        status: 'active',
        updatedAt: new Date(),
      })
      .where(eq(tenants.id, id))
      .returning();
    
    // Invalidate cache
    tenantCache.delete(id);
    
    return result[0] || null;
  }
  
  /**
   * Deactivate a tenant
   */
  async deactivateTenant(id: number) {
    const result = await db.update(tenants)
      .set({
        status: 'inactive',
        updatedAt: new Date(),
      })
      .where(eq(tenants.id, id))
      .returning();
    
    // Invalidate cache
    tenantCache.delete(id);
    
    return result[0] || null;
  }
  
  /**
   * Get all role templates
   */
  async getAllRoleTemplates() {
    return await db.select().from(tenantRoleTemplates);
  }
  
  /**
   * Get role template by ID
   */
  async getRoleTemplateById(id: number) {
    const result = await db.select().from(tenantRoleTemplates).where(eq(tenantRoleTemplates.id, id));
    return result[0] || null;
  }
  
  /**
   * Create a new role template
   */
  async createRoleTemplate(data: NewTenantRoleTemplate) {
    const result = await db.insert(tenantRoleTemplates).values(data).returning();
    return result[0];
  }
  
  /**
   * Update a role template
   */
  async updateRoleTemplate(id: number, data: Partial<NewTenantRoleTemplate>) {
    const result = await db.update(tenantRoleTemplates)
      .set({
        ...data,
        updatedAt: new Date(),
      })
      .where(eq(tenantRoleTemplates.id, id))
      .returning();
    
    return result[0] || null;
  }
  
  /**
   * Delete a role template
   */
  async deleteRoleTemplate(id: number) {
    const result = await db.delete(tenantRoleTemplates)
      .where(eq(tenantRoleTemplates.id, id))
      .returning();
    
    return result[0] || null;
  }
  
  /**
   * Apply role templates to a tenant
   */
  async applyRoleTemplate(tenantId: number, templateId: number) {
    // Get the template
    const template = await this.getRoleTemplateById(templateId);
    if (!template) return false;
    
    // Create a new role for the tenant based on the template
    const role = await db.insert(roles).values({
      name: template.name,
      description: template.description,
      tenantId,
    }).returning();
    
    if (!role[0]) return false;
    
    // Parse permissions from template
    const templatePermissions = template.permissions as string[];
    
    // For each permission in the template, find or create the permission and link to role
    for (const permName of templatePermissions) {
      // Find or create permission
      let perm = await db.select().from(permissions)
        .where(
          and(
            eq(permissions.name, permName),
            eq(permissions.tenantId, tenantId)
          )
        );
      
      if (!perm[0]) {
        // Create permission
        const newPerm = await db.insert(permissions).values({
          name: permName,
          description: `Auto-created from template ${template.name}`,
          tenantId,
        }).returning();
        
        if (newPerm[0]) {
          // Link permission to role
          await db.insert(rolePermissions).values({
            roleId: role[0].id,
            permissionId: newPerm[0].id,
          });
        }
      } else {
        // Link existing permission to role
        await db.insert(rolePermissions).values({
          roleId: role[0].id,
          permissionId: perm[0].id,
        });
      }
    }
    
    return true;
  }
  
  /**
   * Apply default role templates to a tenant
   */
  async applyDefaultRoleTemplates(tenantId: number) {
    // Get all default templates
    const defaultTemplates = await db.select().from(tenantRoleTemplates)
      .where(eq(tenantRoleTemplates.isDefault, true));
    
    // Apply each template
    for (const template of defaultTemplates) {
      await this.applyRoleTemplate(tenantId, template.id);
    }
    
    return true;
  }
  
  /**
   * Clear tenant cache
   */
  clearCache() {
    tenantCache.clear();
    domainCache.clear();
  }
  
  /**
   * Get tenant feature flags
   */
  async getTenantFeatureFlags(id: number) {
    const tenant = await this.getTenantById(id);
    if (!tenant) return null;
    
    try {
      const settings = JSON.parse(tenant.settings || '{}');
      return settings.features || {};
    } catch (error) {
      return {};
    }
  }
  
  /**
   * Update tenant feature flags
   */
  async updateTenantFeatureFlags(id: number, features: Record<string, boolean>) {
    const tenant = await this.getTenantById(id);
    if (!tenant) return null;
    
    try {
      const settings = JSON.parse(tenant.settings || '{}');
      settings.features = { ...settings.features, ...features };
      const updatedSettings = JSON.stringify(settings);
      
      const result = await db.update(tenants)
        .set({
          settings: updatedSettings,
          updatedAt: new Date(),
        })
        .where(eq(tenants.id, id))
        .returning();
      
      // Invalidate cache
      tenantCache.delete(id);
      
      return result[0] || null;
    } catch (error) {
      logger.error('Error updating tenant feature flags', {
        error: error instanceof Error ? error.message : 'Unknown error',
        tenantId: id
      });
      return null;
    }
  }
  
  /**
   * Get tenant rate limits
   */
  async getTenantRateLimits(id: number) {
    const tenant = await this.getTenantById(id);
    if (!tenant) return null;
    
    try {
      const settings = JSON.parse(tenant.settings || '{}');
      const rateLimits = settings.rateLimits || {
        enabled: false,
        requestsPerMinute: 60,
        requestsPerHour: 1000,
        requestsPerDay: 10000,
        overrideGlobalLimits: false,
        pathSpecificLimits: {}
      };
      
      return rateLimits;
    } catch (error) {
      return {
        enabled: false,
        requestsPerMinute: 60,
        requestsPerHour: 1000,
        requestsPerDay: 10000,
        overrideGlobalLimits: false,
        pathSpecificLimits: {}
      };
    }
  }
  
  /**
   * Update tenant rate limits
   */
  async updateTenantRateLimits(id: number, rateLimits: Record<string, any>) {
    const tenant = await this.getTenantById(id);
    if (!tenant) return null;
    
    try {
      const settings = JSON.parse(tenant.settings || '{}');
      const currentRateLimits = settings.rateLimits || {};
      const currentPathSpecificLimits = currentRateLimits.pathSpecificLimits || {};
      
      settings.rateLimits = { 
        ...currentRateLimits, 
        ...rateLimits,
        pathSpecificLimits: {
          ...currentPathSpecificLimits,
          ...(rateLimits.pathSpecificLimits || {})
        }
      };
      const updatedSettings = JSON.stringify(settings);
      
      const result = await db.update(tenants)
        .set({
          settings: updatedSettings,
          updatedAt: new Date(),
        })
        .where(eq(tenants.id, id))
        .returning();
      
      // Invalidate cache
      tenantCache.delete(id);
      
      return result[0] || null;
    } catch (error) {
      logger.error('Error updating tenant rate limits', {
        error: error instanceof Error ? error.message : 'Unknown error',
        tenantId: id
      });
      return null;
    }
  }
  
  /**
   * Get tenant analytics data
   */
  async getTenantAnalytics(id: number, options: { period: string; startDate?: Date; endDate?: Date }) {
    const tenant = await this.getTenantById(id);
    if (!tenant) return null;
    
    // This is a placeholder implementation
    // In a real implementation, you would query analytics data from a database or analytics service
    
    // Mock data for demonstration
    const mockData = {
      totalRequests: Math.floor(Math.random() * 10000) + 1000,
      averageResponseTime: Math.random() * 100 + 50,
      errorRate: Math.random() * 5,
      activeUsers: Math.floor(Math.random() * 100) + 10,
      requestsByPath: {
        '/api/users': Math.floor(Math.random() * 1000) + 100,
        '/api/auth/login': Math.floor(Math.random() * 500) + 200,
        '/api/products': Math.floor(Math.random() * 800) + 300,
      },
      requestsByMethod: {
        GET: Math.floor(Math.random() * 5000) + 2000,
        POST: Math.floor(Math.random() * 2000) + 500,
        PUT: Math.floor(Math.random() * 1000) + 200,
        DELETE: Math.floor(Math.random() * 500) + 50,
      },
      requestsByDay: {} as Record<string, number>,
      topUsers: [
        { userId: 1, name: 'John Doe', email: 'john@example.com', requestCount: Math.floor(Math.random() * 500) + 100 },
        { userId: 2, name: 'Jane Smith', email: 'jane@example.com', requestCount: Math.floor(Math.random() * 400) + 80 },
        { userId: 3, name: 'Bob Johnson', email: 'bob@example.com', requestCount: Math.floor(Math.random() * 300) + 60 },
      ]
    };
    
    // Generate daily data based on the period
    const endDate = options.endDate || new Date();
    let startDate: Date;
    
    switch (options.period) {
      case 'day':
        startDate = new Date(endDate);
        startDate.setDate(endDate.getDate() - 1);
        break;
      case 'week':
        startDate = new Date(endDate);
        startDate.setDate(endDate.getDate() - 7);
        break;
      case 'month':
        startDate = new Date(endDate);
        startDate.setMonth(endDate.getMonth() - 1);
        break;
      case 'year':
        startDate = new Date(endDate);
        startDate.setFullYear(endDate.getFullYear() - 1);
        break;
      default:
        startDate = options.startDate || new Date(endDate);
        startDate.setDate(endDate.getDate() - 7);
    }
    
    // Generate daily data
    const currentDate = new Date(startDate);
    while (currentDate <= endDate) {
      const dateString = currentDate.toISOString().split('T')[0];
      mockData.requestsByDay[dateString] = Math.floor(Math.random() * 1000) + 100;
      currentDate.setDate(currentDate.getDate() + 1);
    }
    
    return mockData;
  }
  
  /**
   * Start tenant onboarding process
   */
  async startTenantOnboarding(id: number, options: { steps?: string[]; welcomeEmail?: boolean; setupAdmin?: boolean }) {
    const tenant = await this.getTenantById(id);
    if (!tenant) return null;
    
    // Default onboarding steps
    const defaultSteps = [
      { id: 'setup_profile', name: 'Setup Tenant Profile' },
      { id: 'invite_users', name: 'Invite Users' },
      { id: 'configure_branding', name: 'Configure Branding' },
      { id: 'setup_permissions', name: 'Setup Permissions' },
      { id: 'configure_features', name: 'Configure Features' },
    ];
    
    // Filter steps if provided
    let stepsToUse = defaultSteps;
    if (options.steps && options.steps.length > 0) {
      stepsToUse = defaultSteps.filter(step => options.steps!.includes(step.id));
    }
    
    // Create onboarding record in tenant metadata
    const onboardingId = `onboarding_${Date.now()}`;
    const startedAt = new Date();
    
    const onboardingData = {
      onboardingId,
      status: 'in_progress',
      progress: 0,
      steps: stepsToUse.map(step => ({
        ...step,
        status: 'pending',
        completedAt: null
      })),
      startedAt,
      completedAt: null
    };
    
    // Update tenant metadata
    const metadata = tenant.metadata || {};
    metadata.onboarding = onboardingData;
    
    await db.update(tenants)
      .set({
        metadata,
        updatedAt: new Date(),
      })
      .where(eq(tenants.id, id));
    
    // Invalidate cache
    tenantCache.delete(id);
    
    // Send welcome email if requested
    if (options.welcomeEmail) {
      // This would be implemented with your email service
      logger.info('Sending welcome email for tenant onboarding', { tenantId: id });
    }
    
    // Setup admin if requested
    if (options.setupAdmin) {
      // This would create or configure admin user
      logger.info('Setting up admin for tenant onboarding', { tenantId: id });
    }
    
    return {
      onboardingId,
      steps: stepsToUse.map(step => ({
        ...step,
        status: 'pending'
      })),
      startedAt
    };
  }
  
  /**
   * Get tenant onboarding status
   */
  async getTenantOnboardingStatus(id: number) {
    const tenant = await this.getTenantById(id);
    if (!tenant) return null;
    
    const metadata = tenant.metadata || {};
    // Add type assertion to avoid undefined index error
    const onboarding = metadata.onboarding as any;
    
    if (!onboarding) return null;
    
    return onboarding;
  }
  
  /**
   * Complete tenant onboarding step
   */
  async completeTenantOnboardingStep(id: number, stepId: string, stepData?: Record<string, any>) {
    const tenant = await this.getTenantById(id);
    if (!tenant) return null;
    
    const metadata = tenant.metadata || {};
    // Add type assertion to avoid undefined index error
    const onboarding = metadata.onboarding as any;
    
    if (!onboarding) return null;
    
    // Find the step
    const stepIndex = onboarding.steps.findIndex((step: any) => step.id === stepId);
    if (stepIndex === -1) return null;
    
    // Update step status
    const completedAt = new Date();
    onboarding.steps[stepIndex].status = 'completed';
    onboarding.steps[stepIndex].completedAt = completedAt;
    
    // Store step data if provided
    if (stepData) {
      onboarding.steps[stepIndex].data = stepData;
    }
    
    // Calculate progress
    const completedSteps = onboarding.steps.filter((step: any) => step.status === 'completed').length;
    onboarding.progress = Math.round((completedSteps / onboarding.steps.length) * 100);
    
    // Check if all steps are completed
    const allCompleted = onboarding.steps.every((step: any) => 
      step.status === 'completed' || step.status === 'skipped'
    );
    
    if (allCompleted) {
      onboarding.status = 'completed';
      onboarding.completedAt = completedAt;
    }
    
    // Update tenant metadata
    await db.update(tenants)
      .set({
        metadata,
        updatedAt: new Date(),
      })
      .where(eq(tenants.id, id));
    
    // Invalidate cache
    tenantCache.delete(id);
    
    return {
      stepId,
      status: 'completed',
      completedAt
    };
  }

  /**
   * Increment the tenant usage count
   */
  async incrementUsageCount(tenantId: number): Promise<boolean> {
    try {
      await db
        .update(tenants)
        .set({
          usageCount: sql`${tenants.usageCount} + 1`,
          lastActivityAt: new Date()
        })
        .where(eq(tenants.id, tenantId));
      
      return true;
    } catch (error) {
      logger.error('Error incrementing tenant usage count', {
        error: error instanceof Error ? error.message : 'Unknown error',
        stack: error instanceof Error ? error.stack : undefined,
        tenantId
      });
      return false;
    }
  }
} 