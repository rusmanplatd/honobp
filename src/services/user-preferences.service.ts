import { db } from '../db';
import { userPreferences } from '../db/schema';
import { eq, and } from 'drizzle-orm';
import { logger } from '../utils/observability/logger';

export interface UserPreference {
  id: number;
  userId: number;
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
  async getUserPreferences(userId: number): Promise<UserPreference | null> {
    try {
      const preferences = await db
        .select()
        .from(userPreferences)
        .where(eq(userPreferences.userId, userId))
        .limit(1);
      
      if (preferences.length === 0) {
        // Create default preferences if none exist
        return this.createDefaultPreferences(userId);
      }
      
      return preferences[0];
    } catch (error) {
      logger.error('Error getting user preferences', {
        error: error instanceof Error ? error.message : 'Unknown error',
        stack: error instanceof Error ? error.stack : undefined,
        userId
      });
      return null;
    }
  }
  
  /**
   * Create default preferences for a user
   */
  async createDefaultPreferences(userId: number): Promise<UserPreference | null> {
    try {
      const [preferences] = await db
        .insert(userPreferences)
        .values({
          userId,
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
      
      return preferences || null;
    } catch (error) {
      logger.error('Error creating default user preferences', {
        error: error instanceof Error ? error.message : 'Unknown error',
        stack: error instanceof Error ? error.stack : undefined,
        userId
      });
      return null;
    }
  }
  
  /**
   * Update user preferences
   */
  async updateUserPreferences(
    userId: number, 
    data: Partial<Omit<UserPreference, 'id' | 'userId' | 'createdAt' | 'updatedAt'>>
  ): Promise<UserPreference | null> {
    try {
      // Check if preferences exist
      const existingPreferences = await db
        .select()
        .from(userPreferences)
        .where(eq(userPreferences.userId, userId))
        .limit(1);
      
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
            ...defaultData,
            ...data,
            updatedAt: new Date()
          })
          .returning();
        
        return preferences || null;
      }
      
      // Update existing preferences
      const [updatedPreferences] = await db
        .update(userPreferences)
        .set({
          ...data,
          updatedAt: new Date()
        })
        .where(eq(userPreferences.userId, userId))
        .returning();
      
      return updatedPreferences || null;
    } catch (error) {
      logger.error('Error updating user preferences', {
        error: error instanceof Error ? error.message : 'Unknown error',
        stack: error instanceof Error ? error.stack : undefined,
        userId
      });
      return null;
    }
  }
  
  /**
   * Set default tenant for user
   */
  async setDefaultTenant(userId: number, tenantId: number | null): Promise<boolean> {
    try {
      // Check if preferences exist
      const existingPreferences = await db
        .select()
        .from(userPreferences)
        .where(eq(userPreferences.userId, userId))
        .limit(1);
      
      if (existingPreferences.length === 0) {
        // Create preferences with default tenant
        await this.createDefaultPreferences(userId);
        
        // Update default tenant
        await db
          .update(userPreferences)
          .set({ defaultTenantId: tenantId })
          .where(eq(userPreferences.userId, userId));
      } else {
        // Update default tenant
        await db
          .update(userPreferences)
          .set({ defaultTenantId: tenantId })
          .where(eq(userPreferences.userId, userId));
      }
      
      return true;
    } catch (error) {
      logger.error('Error setting default tenant', {
        error: error instanceof Error ? error.message : 'Unknown error',
        stack: error instanceof Error ? error.stack : undefined,
        userId,
        tenantId
      });
      return false;
    }
  }
  
  /**
   * Update theme preference
   */
  async updateTheme(userId: number, theme: string): Promise<boolean> {
    try {
      await this.updateUserPreferences(userId, { theme });
      return true;
    } catch (error) {
      logger.error('Error updating theme preference', {
        error: error instanceof Error ? error.message : 'Unknown error',
        stack: error instanceof Error ? error.stack : undefined,
        userId,
        theme
      });
      return false;
    }
  }
  
  /**
   * Update language preference
   */
  async updateLanguage(userId: number, language: string): Promise<boolean> {
    try {
      await this.updateUserPreferences(userId, { language });
      return true;
    } catch (error) {
      logger.error('Error updating language preference', {
        error: error instanceof Error ? error.message : 'Unknown error',
        stack: error instanceof Error ? error.stack : undefined,
        userId,
        language
      });
      return false;
    }
  }
  
  /**
   * Update timezone preference
   */
  async updateTimezone(userId: number, timezone: string): Promise<boolean> {
    try {
      await this.updateUserPreferences(userId, { timezone });
      return true;
    } catch (error) {
      logger.error('Error updating timezone preference', {
        error: error instanceof Error ? error.message : 'Unknown error',
        stack: error instanceof Error ? error.stack : undefined,
        userId,
        timezone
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
    timeFormat: string
  ): Promise<boolean> {
    try {
      await this.updateUserPreferences(userId, { dateFormat, timeFormat });
      return true;
    } catch (error) {
      logger.error('Error updating date/time format preferences', {
        error: error instanceof Error ? error.message : 'Unknown error',
        stack: error instanceof Error ? error.stack : undefined,
        userId,
        dateFormat,
        timeFormat
      });
      return false;
    }
  }
  
  /**
   * Update accessibility preferences
   */
  async updateAccessibilitySettings(
    userId: number, 
    accessibilitySettings: Record<string, any>
  ): Promise<boolean> {
    try {
      const currentPrefs = await this.getUserPreferences(userId);
      
      if (!currentPrefs) {
        return false;
      }
      
      const currentSettings = currentPrefs.accessibility || {};
      const updatedSettings = { ...currentSettings, ...accessibilitySettings };
      
      await this.updateUserPreferences(userId, { accessibility: updatedSettings });
      return true;
    } catch (error) {
      logger.error('Error updating accessibility preferences', {
        error: error instanceof Error ? error.message : 'Unknown error',
        stack: error instanceof Error ? error.stack : undefined,
        userId
      });
      return false;
    }
  }
  
  /**
   * Update custom settings
   */
  async updateCustomSettings(
    userId: number, 
    customSettings: Record<string, any>
  ): Promise<boolean> {
    try {
      const currentPrefs = await this.getUserPreferences(userId);
      
      if (!currentPrefs) {
        return false;
      }
      
      const currentSettings = currentPrefs.customSettings || {};
      const updatedSettings = { ...currentSettings, ...customSettings };
      
      await this.updateUserPreferences(userId, { customSettings: updatedSettings });
      return true;
    } catch (error) {
      logger.error('Error updating custom settings', {
        error: error instanceof Error ? error.message : 'Unknown error',
        stack: error instanceof Error ? error.stack : undefined,
        userId
      });
      return false;
    }
  }
} 