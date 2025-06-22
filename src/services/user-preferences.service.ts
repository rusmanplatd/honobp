import { db } from '../db';
import { userPreferences } from '../db/schema';
import { eq, and, or, isNull } from 'drizzle-orm';
import { logger } from '../utils/observability/logger';

export interface UserPreference {
  id: number;
  userId: number;
  tenantId: number | null;
  theme: string;
  language: string;
  timezone: string;
  dateFormat: string;
  timeFormat: string;
  defaultTenantId: number | null;
  notifications: Record<string, any>;
  accessibility: Record<string, any>;
  customSettings: Record<string, any>;
  createdAt: Date;
  updatedAt: Date;
}

export class UserPreferencesService {
  /**
   * Get user preferences
   */
  async getUserPreferences(userId: number, tenantId?: number): Promise<UserPreference | null> {
    try {
      let preferences;
      
      if (tenantId !== undefined) {
        // Try to find preferences with matching tenant ID or null tenant ID (system-wide)
        preferences = await db
          .select()
          .from(userPreferences)
          .where(
            and(
              eq(userPreferences.userId, userId),
              or(
                eq(userPreferences.tenantId, tenantId),
                isNull(userPreferences.tenantId)
              )
            )
          )
          .limit(1);
      } else {
        // Just filter by user ID
        preferences = await db
          .select()
          .from(userPreferences)
          .where(eq(userPreferences.userId, userId))
          .limit(1);
      }
      
      if (preferences.length === 0) {
        // Create default preferences if none exist
        return this.createDefaultPreferences(userId, tenantId || null);
      }
      
      return preferences[0] as UserPreference;
    } catch (error) {
      logger.error('Error getting user preferences', {
        error: error instanceof Error ? error.message : 'Unknown error',
        stack: error instanceof Error ? error.stack : undefined,
        userId,
        tenantId
      });
      return null;
    }
  }
  
  /**
   * Create default preferences for a user
   */
  async createDefaultPreferences(userId: number, tenantId: number | null = null): Promise<UserPreference | null> {
    try {
      const [preferences] = await db
        .insert(userPreferences)
        .values({
          userId,
          tenantId,
          theme: 'light',
          language: 'en',
          timezone: 'UTC',
          dateFormat: 'YYYY-MM-DD',
          timeFormat: 'HH:mm:ss',
          notifications: {},
          accessibility: {},
          customSettings: {}
        })
        .returning();
      
      return preferences as UserPreference || null;
    } catch (error) {
      logger.error('Error creating default user preferences', {
        error: error instanceof Error ? error.message : 'Unknown error',
        stack: error instanceof Error ? error.stack : undefined,
        userId,
        tenantId
      });
      return null;
    }
  }
  
  /**
   * Update user preferences
   */
  async updateUserPreferences(
    userId: number, 
    data: Partial<Omit<UserPreference, 'id' | 'userId' | 'createdAt' | 'updatedAt'>>,
    tenantId?: number
  ): Promise<UserPreference | null> {
    try {
      let existingPreferences;
      
      if (tenantId !== undefined) {
        existingPreferences = await db
          .select()
          .from(userPreferences)
          .where(
            and(
              eq(userPreferences.userId, userId),
              eq(userPreferences.tenantId, tenantId)
            )
          )
          .limit(1);
      } else {
        existingPreferences = await db
          .select()
          .from(userPreferences)
          .where(eq(userPreferences.userId, userId))
          .limit(1);
      }
      
      if (existingPreferences.length === 0) {
        // Create preferences with provided data
        const defaultData = {
          theme: 'light',
          language: 'en',
          timezone: 'UTC',
          dateFormat: 'YYYY-MM-DD',
          timeFormat: 'HH:mm:ss',
          notifications: {},
          accessibility: {},
          customSettings: {}
        };
        
        const [preferences] = await db
          .insert(userPreferences)
          .values({
            userId,
            tenantId: tenantId ?? null,
            ...defaultData,
            ...data,
            updatedAt: new Date()
          })
          .returning();
        
        return preferences as UserPreference || null;
      }
      
      // Update existing preferences
      let updateResult;
      
      if (tenantId !== undefined) {
        updateResult = await db
          .update(userPreferences)
          .set({
            ...data,
            updatedAt: new Date()
          })
          .where(
            and(
              eq(userPreferences.userId, userId),
              eq(userPreferences.tenantId, tenantId)
            )
          )
          .returning();
      } else {
        updateResult = await db
          .update(userPreferences)
          .set({
            ...data,
            updatedAt: new Date()
          })
          .where(eq(userPreferences.userId, userId))
          .returning();
      }
      
      return updateResult[0] as UserPreference || null;
    } catch (error) {
      logger.error('Error updating user preferences', {
        error: error instanceof Error ? error.message : 'Unknown error',
        stack: error instanceof Error ? error.stack : undefined,
        userId,
        tenantId
      });
      return null;
    }
  }
  
  /**
   * Set default tenant for user
   */
  async setDefaultTenant(userId: number, defaultTenantId: number | null, currentTenantId?: number): Promise<boolean> {
    try {
      let existingPreferences;
      
      if (currentTenantId !== undefined) {
        existingPreferences = await db
          .select()
          .from(userPreferences)
          .where(
            and(
              eq(userPreferences.userId, userId),
              eq(userPreferences.tenantId, currentTenantId)
            )
          )
          .limit(1);
      } else {
        existingPreferences = await db
          .select()
          .from(userPreferences)
          .where(eq(userPreferences.userId, userId))
          .limit(1);
      }
      
      if (existingPreferences.length === 0) {
        // Create preferences with default tenant
        await this.createDefaultPreferences(userId, currentTenantId || null);
        
        // Update default tenant
        if (currentTenantId !== undefined) {
          await db
            .update(userPreferences)
            .set({ defaultTenantId })
            .where(
              and(
                eq(userPreferences.userId, userId),
                eq(userPreferences.tenantId, currentTenantId)
              )
            );
        } else {
          await db
            .update(userPreferences)
            .set({ defaultTenantId })
            .where(eq(userPreferences.userId, userId));
        }
      } else {
        // Update default tenant
        if (currentTenantId !== undefined) {
          await db
            .update(userPreferences)
            .set({ defaultTenantId })
            .where(
              and(
                eq(userPreferences.userId, userId),
                eq(userPreferences.tenantId, currentTenantId)
              )
            );
        } else {
          await db
            .update(userPreferences)
            .set({ defaultTenantId })
            .where(eq(userPreferences.userId, userId));
        }
      }
      
      return true;
    } catch (error) {
      logger.error('Error setting default tenant', {
        error: error instanceof Error ? error.message : 'Unknown error',
        stack: error instanceof Error ? error.stack : undefined,
        userId,
        defaultTenantId,
        currentTenantId
      });
      return false;
    }
  }
  
  /**
   * Update theme preference
   */
  async updateTheme(userId: number, theme: string, tenantId?: number): Promise<boolean> {
    try {
      await this.updateUserPreferences(userId, { theme }, tenantId);
      return true;
    } catch (error) {
      logger.error('Error updating theme preference', {
        error: error instanceof Error ? error.message : 'Unknown error',
        stack: error instanceof Error ? error.stack : undefined,
        userId,
        theme,
        tenantId
      });
      return false;
    }
  }
  
  /**
   * Update language preference
   */
  async updateLanguage(userId: number, language: string, tenantId?: number): Promise<boolean> {
    try {
      await this.updateUserPreferences(userId, { language }, tenantId);
      return true;
    } catch (error) {
      logger.error('Error updating language preference', {
        error: error instanceof Error ? error.message : 'Unknown error',
        stack: error instanceof Error ? error.stack : undefined,
        userId,
        language,
        tenantId
      });
      return false;
    }
  }
  
  /**
   * Update timezone preference
   */
  async updateTimezone(userId: number, timezone: string, tenantId?: number): Promise<boolean> {
    try {
      await this.updateUserPreferences(userId, { timezone }, tenantId);
      return true;
    } catch (error) {
      logger.error('Error updating timezone preference', {
        error: error instanceof Error ? error.message : 'Unknown error',
        stack: error instanceof Error ? error.stack : undefined,
        userId,
        timezone,
        tenantId
      });
      return false;
    }
  }
  
  /**
   * Update date and time format preferences
   */
  async updateDateTimeFormats(
    userId: number, 
    dateFormat: string, 
    timeFormat: string,
    tenantId?: number
  ): Promise<boolean> {
    try {
      await this.updateUserPreferences(userId, { dateFormat, timeFormat }, tenantId);
      return true;
    } catch (error) {
      logger.error('Error updating date/time format preferences', {
        error: error instanceof Error ? error.message : 'Unknown error',
        stack: error instanceof Error ? error.stack : undefined,
        userId,
        dateFormat,
        timeFormat,
        tenantId
      });
      return false;
    }
  }
  
  /**
   * Update accessibility settings
   */
  async updateAccessibilitySettings(
    userId: number, 
    accessibilitySettings: Record<string, any>,
    tenantId?: number
  ): Promise<boolean> {
    try {
      await this.updateUserPreferences(userId, { accessibility: accessibilitySettings }, tenantId);
      return true;
    } catch (error) {
      logger.error('Error updating accessibility settings', {
        error: error instanceof Error ? error.message : 'Unknown error',
        stack: error instanceof Error ? error.stack : undefined,
        userId,
        tenantId
      });
      return false;
    }
  }
  
  /**
   * Update custom settings
   */
  async updateCustomSettings(
    userId: number, 
    customSettings: Record<string, any>,
    tenantId?: number
  ): Promise<boolean> {
    try {
      await this.updateUserPreferences(userId, { customSettings }, tenantId);
      return true;
    } catch (error) {
      logger.error('Error updating custom settings', {
        error: error instanceof Error ? error.message : 'Unknown error',
        stack: error instanceof Error ? error.stack : undefined,
        userId,
        tenantId
      });
      return false;
    }
  }
} 