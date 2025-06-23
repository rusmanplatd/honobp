import type { Context } from 'hono';
import { z } from 'zod';
import { HTTPException } from 'hono/http-exception';
import * as userPreferencesService from '../services/user-preferences.service';
import { logger } from '../utils/observability/logger';
import { getTenantId } from '../utils/tenantUtils';
import type { UserPreference } from '../db/schema';

// Validation schemas
export const updatePreferencesSchema = z.object({
  theme: z.string().optional(),
  language: z.string().optional(),
  timezone: z.string().optional(),
  dateFormat: z.string().optional(),
  timeFormat: z.string().optional(),
  defaultTenantId: z.string().nullable().optional(),
  notifications: z.record(z.any()).optional(),
  accessibility: z.record(z.any()).optional(),
  customSettings: z.record(z.any()).optional(),
});

export const updateThemeSchema = z.object({
  theme: z.string(),
});

export const updateLanguageSchema = z.object({
  language: z.string(),
});

export const updateTimezoneSchema = z.object({
  timezone: z.string(),
});

export const updateDateTimeFormatsSchema = z.object({
  dateFormat: z.string(),
  timeFormat: z.string(),
});

export const updateAccessibilitySchema = z.object({
  accessibility: z.record(z.any()),
});

export const updateCustomSettingsSchema = z.object({
  customSettings: z.record(z.any()),
});

export const setDefaultTenantSchema = z.object({
  tenantId: z.string().nullable(),
});

// Response schemas
export const userPreferenceSchema = z.object({
  id: z.string(),
  userId: z.string(),
  tenantId: z.string().nullable(),
  theme: z.string(),
  language: z.string(),
  timezone: z.string(),
  dateFormat: z.string(),
  timeFormat: z.string(),
  defaultTenantId: z.string().nullable(),
  notifications: z.record(z.any()),
  accessibility: z.record(z.any()),
  customSettings: z.record(z.any()),
  createdAt: z.date(),
  updatedAt: z.date(),
});

export const userPreferenceResponseSchema = z.object({
  success: z.boolean(),
  data: userPreferenceSchema,
});

export const errorResponseSchema = z.object({
  success: z.boolean(),
  message: z.string(),
});

/**
 * Get user preferences
 */
export async function getUserPreferences(c: Context) {
  try {
    const user = c.get('user');
    const userId = user.id;
    const tenantId = getTenantId(c);
    
    const preferences = await userPreferencesService.getUserPreferences(userId, tenantId);
    
    if (!preferences) {
      return c.json({
        success: false,
        message: 'Failed to get preferences',
      }, 500);
    }
    
    return c.json({
      success: true,
      data: preferences,
    });
  } catch (error) {
    logger.error('Error getting user preferences', {
      error: error instanceof Error ? error.message : 'Unknown error',
      stack: error instanceof Error ? error.stack : undefined,
      tenantId: getTenantId(c)
    });
    
    throw new HTTPException(500, { message: 'Failed to get preferences' });
  }
}

/**
 * Update user preferences
 */
export async function updateUserPreferences(c: Context) {
  try {
    const user = c.get('user');
    const userId = user.id;
    const tenantId = getTenantId(c);
    const data = await c.req.json();
    
    // Validate request data
    const validationResult = updatePreferencesSchema.safeParse(data);
    if (!validationResult.success) {
      return c.json({
        success: false,
        message: 'Invalid input',
        errors: validationResult.error.errors,
      }, 400);
    }
    
    const validData = validationResult.data;
    
    // Update preferences
    const updatedPreferences = await userPreferencesService.updateUserPreferences(
      userId,
      validData,
      tenantId
    );
    
    if (!updatedPreferences) {
      return c.json({
        success: false,
        message: 'Failed to update preferences',
      }, 500);
    }
    
    return c.json({
      success: true,
      data: updatedPreferences,
    });
  } catch (error) {
    logger.error('Error updating user preferences', {
      error: error instanceof Error ? error.message : 'Unknown error',
      stack: error instanceof Error ? error.stack : undefined,
      tenantId: getTenantId(c)
    });
    
    throw new HTTPException(500, { message: 'Failed to update preferences' });
  }
}

/**
 * Update theme
 */
export async function updateTheme(c: Context) {
  try {
    const user = c.get('user');
    const userId = user.id;
    const tenantId = getTenantId(c);
    const data = await c.req.json();
    
    // Validate request data
    const validationResult = updateThemeSchema.safeParse(data);
    if (!validationResult.success) {
      return c.json({
        success: false,
        message: 'Invalid input',
        errors: validationResult.error.errors,
      }, 400);
    }
    
    const { theme } = validationResult.data;
    
    // Update theme
    const updatedPreferences = await userPreferencesService.updateTheme(
      userId,
      theme,
      tenantId
    );
    
    if (!updatedPreferences) {
      return c.json({
        success: false,
        message: 'Failed to update theme',
      }, 500);
    }
    
    return c.json({
      success: true,
      data: updatedPreferences,
    });
  } catch (error) {
    logger.error('Error updating theme', {
      error: error instanceof Error ? error.message : 'Unknown error',
      stack: error instanceof Error ? error.stack : undefined,
      tenantId: getTenantId(c)
    });
    
    throw new HTTPException(500, { message: 'Failed to update theme' });
  }
}

/**
 * Update language
 */
export async function updateLanguage(c: Context) {
  try {
    const user = c.get('user');
    const userId = user.id;
    const tenantId = getTenantId(c);
    const data = await c.req.json();
    
    // Validate request data
    const validationResult = updateLanguageSchema.safeParse(data);
    if (!validationResult.success) {
      return c.json({
        success: false,
        message: 'Invalid input',
        errors: validationResult.error.errors,
      }, 400);
    }
    
    const { language } = validationResult.data;
    
    // Update language
    const updatedPreferences = await userPreferencesService.updateLanguage(
      userId,
      language,
      tenantId
    );
    
    if (!updatedPreferences) {
      return c.json({
        success: false,
        message: 'Failed to update language',
      }, 500);
    }
    
    return c.json({
      success: true,
      data: updatedPreferences,
    });
  } catch (error) {
    logger.error('Error updating language', {
      error: error instanceof Error ? error.message : 'Unknown error',
      stack: error instanceof Error ? error.stack : undefined,
      tenantId: getTenantId(c)
    });
    
    throw new HTTPException(500, { message: 'Failed to update language' });
  }
}

/**
 * Update timezone
 */
export async function updateTimezone(c: Context) {
  try {
    const user = c.get('user');
    const userId = user.id;
    const tenantId = getTenantId(c);
    const data = await c.req.json();
    
    // Validate request data
    const validationResult = updateTimezoneSchema.safeParse(data);
    if (!validationResult.success) {
      return c.json({
        success: false,
        message: 'Invalid input',
        errors: validationResult.error.errors,
      }, 400);
    }
    
    const { timezone } = validationResult.data;
    
    // Update timezone
    const updatedPreferences = await userPreferencesService.updateTimezone(
      userId,
      timezone,
      tenantId
    );
    
    if (!updatedPreferences) {
      return c.json({
        success: false,
        message: 'Failed to update timezone',
      }, 500);
    }
    
    return c.json({
      success: true,
      data: updatedPreferences,
    });
  } catch (error) {
    logger.error('Error updating timezone', {
      error: error instanceof Error ? error.message : 'Unknown error',
      stack: error instanceof Error ? error.stack : undefined,
      tenantId: getTenantId(c)
    });
    
    throw new HTTPException(500, { message: 'Failed to update timezone' });
  }
}

/**
 * Update date and time formats
 */
export async function updateDateTimeFormats(c: Context) {
  try {
    const user = c.get('user');
    const userId = user.id;
    const tenantId = getTenantId(c);
    const data = await c.req.json();
    
    // Validate request data
    const validationResult = updateDateTimeFormatsSchema.safeParse(data);
    if (!validationResult.success) {
      return c.json({
        success: false,
        message: 'Invalid input',
        errors: validationResult.error.errors,
      }, 400);
    }
    
    const { dateFormat, timeFormat } = validationResult.data;
    
    // Update date and time formats
    const updatedPreferences = await userPreferencesService.updateDateTimeFormats(
      userId,
      dateFormat,
      timeFormat,
      tenantId
    );
    
    if (!updatedPreferences) {
      return c.json({
        success: false,
        message: 'Failed to update date and time formats',
      }, 500);
    }
    
    return c.json({
      success: true,
      data: updatedPreferences,
    });
  } catch (error) {
    logger.error('Error updating date and time formats', {
      error: error instanceof Error ? error.message : 'Unknown error',
      stack: error instanceof Error ? error.stack : undefined,
      tenantId: getTenantId(c)
    });
    
    throw new HTTPException(500, { message: 'Failed to update date and time formats' });
  }
} 