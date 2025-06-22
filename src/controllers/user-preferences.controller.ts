import type { Context } from 'hono';
import { OpenAPIHono, createRoute } from '@hono/zod-openapi';
import { z } from 'zod';
import { HTTPException } from 'hono/http-exception';
import { UserPreferencesService } from '../services/user-preferences.service';
import { logger } from '../utils/observability/logger';
import { getTenantId } from '../utils/tenantUtils';

const userPreferencesService = new UserPreferencesService();

// Validation schemas
const updatePreferencesSchema = z.object({
  theme: z.string().optional(),
  language: z.string().optional(),
  timezone: z.string().optional(),
  dateFormat: z.string().optional(),
  timeFormat: z.string().optional(),
  defaultTenantId: z.number().nullable().optional(),
  notifications: z.record(z.any()).optional(),
  accessibility: z.record(z.any()).optional(),
  customSettings: z.record(z.any()).optional(),
});

const updateThemeSchema = z.object({
  theme: z.string(),
});

const updateLanguageSchema = z.object({
  language: z.string(),
});

const updateTimezoneSchema = z.object({
  timezone: z.string(),
});

const updateDateTimeFormatsSchema = z.object({
  dateFormat: z.string(),
  timeFormat: z.string(),
});

const updateAccessibilitySchema = z.object({
  accessibility: z.record(z.any()),
});

const updateCustomSettingsSchema = z.object({
  customSettings: z.record(z.any()),
});

const setDefaultTenantSchema = z.object({
  tenantId: z.number().nullable(),
});

// Response schemas
const userPreferenceSchema = z.object({
  id: z.number(),
  theme: z.string(),
  language: z.string(),
  timezone: z.string(),
  dateFormat: z.string(),
  timeFormat: z.string(),
  defaultTenantId: z.number().nullable(),
  notifications: z.record(z.any()),
  accessibility: z.record(z.any()),
  customSettings: z.record(z.any()),
});

const userPreferenceResponseSchema = z.object({
  success: z.boolean(),
  data: userPreferenceSchema,
});

const errorResponseSchema = z.object({
  success: z.boolean(),
  message: z.string(),
});

// Routes
export const userPreferencesRoutes = new OpenAPIHono()
  // Get user preferences
  .openapi(
    createRoute({
      method: 'get',
      path: '/',
      tags: ['User Preferences'],
      summary: 'Get user preferences',
      description: 'Returns the preferences of the authenticated user',
      security: [{ bearerAuth: [] }],
      responses: {
        200: {
          description: 'User preferences',
          content: {
            'application/json': {
              schema: userPreferenceResponseSchema,
            },
          },
        },
        401: {
          description: 'Unauthorized',
          content: {
            'application/json': {
              schema: errorResponseSchema,
            },
          },
        },
      },
    }),
    async (c) => {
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
  )
  
  // Update user preferences
  .openapi(
    createRoute({
      method: 'put',
      path: '/',
      tags: ['User Preferences'],
      summary: 'Update user preferences',
      description: 'Updates the preferences of the authenticated user',
      security: [{ bearerAuth: [] }],
      request: {
        body: {
          content: {
            'application/json': {
              schema: updatePreferencesSchema,
            },
          },
        },
      },
      responses: {
        200: {
          description: 'User preferences updated',
          content: {
            'application/json': {
              schema: userPreferenceResponseSchema,
            },
          },
        },
        400: {
          description: 'Invalid input',
          content: {
            'application/json': {
              schema: errorResponseSchema,
            },
          },
        },
        401: {
          description: 'Unauthorized',
          content: {
            'application/json': {
              schema: errorResponseSchema,
            },
          },
        },
      },
    }),
    async (c) => {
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
  )
  
  // Update theme
  .openapi(
    createRoute({
      method: 'put',
      path: '/theme',
      tags: ['User Preferences'],
      summary: 'Update theme',
      description: 'Updates the theme preference of the authenticated user',
      security: [{ bearerAuth: [] }],
      request: {
        body: {
          content: {
            'application/json': {
              schema: updateThemeSchema,
            },
          },
        },
      },
      responses: {
        200: {
          description: 'Theme updated',
          content: {
            'application/json': {
              schema: z.object({
                success: z.boolean(),
                message: z.string(),
              }),
            },
          },
        },
        400: {
          description: 'Invalid input',
          content: {
            'application/json': {
              schema: errorResponseSchema,
            },
          },
        },
        401: {
          description: 'Unauthorized',
          content: {
            'application/json': {
              schema: errorResponseSchema,
            },
          },
        },
      },
    }),
    async (c) => {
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
        const success = await userPreferencesService.updateTheme(userId, theme, tenantId);
        
        if (!success) {
          return c.json({
            success: false,
            message: 'Failed to update theme',
          }, 500);
        }
        
        return c.json({
          success: true,
          message: 'Theme updated',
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
  )
  
  // Update language
  .openapi(
    createRoute({
      method: 'put',
      path: '/language',
      tags: ['User Preferences'],
      summary: 'Update language',
      description: 'Updates the language preference of the authenticated user',
      security: [{ bearerAuth: [] }],
      request: {
        body: {
          content: {
            'application/json': {
              schema: updateLanguageSchema,
            },
          },
        },
      },
      responses: {
        200: {
          description: 'Language updated',
          content: {
            'application/json': {
              schema: z.object({
                success: z.boolean(),
                message: z.string(),
              }),
            },
          },
        },
        400: {
          description: 'Invalid input',
          content: {
            'application/json': {
              schema: errorResponseSchema,
            },
          },
        },
        401: {
          description: 'Unauthorized',
          content: {
            'application/json': {
              schema: errorResponseSchema,
            },
          },
        },
      },
    }),
    async (c) => {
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
        const success = await userPreferencesService.updateLanguage(userId, language, tenantId);
        
        if (!success) {
          return c.json({
            success: false,
            message: 'Failed to update language',
          }, 500);
        }
        
        return c.json({
          success: true,
          message: 'Language updated',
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
  )
  
  // Update timezone
  .openapi(
    createRoute({
      method: 'put',
      path: '/timezone',
      tags: ['User Preferences'],
      summary: 'Update timezone',
      description: 'Updates the timezone preference of the authenticated user',
      security: [{ bearerAuth: [] }],
      request: {
        body: {
          content: {
            'application/json': {
              schema: updateTimezoneSchema,
            },
          },
        },
      },
      responses: {
        200: {
          description: 'Timezone updated',
          content: {
            'application/json': {
              schema: z.object({
                success: z.boolean(),
                message: z.string(),
              }),
            },
          },
        },
        400: {
          description: 'Invalid input',
          content: {
            'application/json': {
              schema: errorResponseSchema,
            },
          },
        },
        401: {
          description: 'Unauthorized',
          content: {
            'application/json': {
              schema: errorResponseSchema,
            },
          },
        },
      },
    }),
    async (c) => {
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
        const success = await userPreferencesService.updateTimezone(userId, timezone, tenantId);
        
        if (!success) {
          return c.json({
            success: false,
            message: 'Failed to update timezone',
          }, 500);
        }
        
        return c.json({
          success: true,
          message: 'Timezone updated',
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
  )
  
  // Update date/time formats
  .openapi(
    createRoute({
      method: 'put',
      path: '/datetime-formats',
      tags: ['User Preferences'],
      summary: 'Update date/time formats',
      description: 'Updates the date/time formats of the authenticated user',
      security: [{ bearerAuth: [] }],
      request: {
        body: {
          content: {
            'application/json': {
              schema: updateDateTimeFormatsSchema,
            },
          },
        },
      },
      responses: {
        200: {
          description: 'Date/time formats updated',
          content: {
            'application/json': {
              schema: z.object({
                success: z.boolean(),
                message: z.string(),
              }),
            },
          },
        },
        400: {
          description: 'Invalid input',
          content: {
            'application/json': {
              schema: errorResponseSchema,
            },
          },
        },
        401: {
          description: 'Unauthorized',
          content: {
            'application/json': {
              schema: errorResponseSchema,
            },
          },
        },
      },
    }),
    async (c) => {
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
        
        // Update date/time formats
        const success = await userPreferencesService.updateDateTimeFormats(
          userId, 
          dateFormat, 
          timeFormat,
          tenantId
        );
        
        if (!success) {
          return c.json({
            success: false,
            message: 'Failed to update date/time formats',
          }, 500);
        }
        
        return c.json({
          success: true,
          message: 'Date/time formats updated',
        });
      } catch (error) {
        logger.error('Error updating date/time formats', {
          error: error instanceof Error ? error.message : 'Unknown error',
          stack: error instanceof Error ? error.stack : undefined,
          tenantId: getTenantId(c)
        });
        
        throw new HTTPException(500, { message: 'Failed to update date/time formats' });
      }
    }
  )
  
  // Set default tenant
  .openapi(
    createRoute({
      method: 'put',
      path: '/default-tenant',
      tags: ['User Preferences'],
      summary: 'Set default tenant',
      description: 'Sets the default tenant for the authenticated user',
      security: [{ bearerAuth: [] }],
      request: {
        body: {
          content: {
            'application/json': {
              schema: setDefaultTenantSchema,
            },
          },
        },
      },
      responses: {
        200: {
          description: 'Default tenant updated',
          content: {
            'application/json': {
              schema: z.object({
                success: z.boolean(),
                message: z.string(),
              }),
            },
          },
        },
        400: {
          description: 'Invalid input',
          content: {
            'application/json': {
              schema: errorResponseSchema,
            },
          },
        },
        401: {
          description: 'Unauthorized',
          content: {
            'application/json': {
              schema: errorResponseSchema,
            },
          },
        },
      },
    }),
    async (c) => {
      try {
        const user = c.get('user');
        const userId = user.id;
        const currentTenantId = getTenantId(c);
        const data = await c.req.json();
        
        // Validate request data
        const validationResult = setDefaultTenantSchema.safeParse(data);
        if (!validationResult.success) {
          return c.json({
            success: false,
            message: 'Invalid input',
            errors: validationResult.error.errors,
          }, 400);
        }
        
        const { tenantId } = validationResult.data;
        
        // Set default tenant
        const success = await userPreferencesService.setDefaultTenant(userId, tenantId, currentTenantId);
        
        if (!success) {
          return c.json({
            success: false,
            message: 'Failed to set default tenant',
          }, 500);
        }
        
        return c.json({
          success: true,
          message: 'Default tenant updated',
        });
      } catch (error) {
        logger.error('Error setting default tenant', {
          error: error instanceof Error ? error.message : 'Unknown error',
          stack: error instanceof Error ? error.stack : undefined,
          tenantId: getTenantId(c)
        });
        
        throw new HTTPException(500, { message: 'Failed to set default tenant' });
      }
    }
  )
  
  // Update accessibility settings
  .openapi(
    createRoute({
      method: 'put',
      path: '/accessibility',
      tags: ['User Preferences'],
      summary: 'Update accessibility settings',
      description: 'Updates the accessibility settings of the authenticated user',
      security: [{ bearerAuth: [] }],
      request: {
        body: {
          content: {
            'application/json': {
              schema: updateAccessibilitySchema,
            },
          },
        },
      },
      responses: {
        200: {
          description: 'Accessibility settings updated',
          content: {
            'application/json': {
              schema: z.object({
                success: z.boolean(),
                message: z.string(),
              }),
            },
          },
        },
        400: {
          description: 'Invalid input',
          content: {
            'application/json': {
              schema: errorResponseSchema,
            },
          },
        },
        401: {
          description: 'Unauthorized',
          content: {
            'application/json': {
              schema: errorResponseSchema,
            },
          },
        },
      },
    }),
    async (c) => {
      try {
        const user = c.get('user');
        const userId = user.id;
        const tenantId = getTenantId(c);
        const data = await c.req.json();
        
        // Validate request data
        const validationResult = updateAccessibilitySchema.safeParse(data);
        if (!validationResult.success) {
          return c.json({
            success: false,
            message: 'Invalid input',
            errors: validationResult.error.errors,
          }, 400);
        }
        
        const { accessibility } = validationResult.data;
        
        // Update accessibility settings
        const success = await userPreferencesService.updateAccessibilitySettings(
          userId, 
          accessibility,
          tenantId
        );
        
        if (!success) {
          return c.json({
            success: false,
            message: 'Failed to update accessibility settings',
          }, 500);
        }
        
        return c.json({
          success: true,
          message: 'Accessibility settings updated',
        });
      } catch (error) {
        logger.error('Error updating accessibility settings', {
          error: error instanceof Error ? error.message : 'Unknown error',
          stack: error instanceof Error ? error.stack : undefined,
          tenantId: getTenantId(c)
        });
        
        throw new HTTPException(500, { message: 'Failed to update accessibility settings' });
      }
    }
  )
  
  // Update custom settings
  .openapi(
    createRoute({
      method: 'put',
      path: '/custom-settings',
      tags: ['User Preferences'],
      summary: 'Update custom settings',
      description: 'Updates the custom settings of the authenticated user',
      security: [{ bearerAuth: [] }],
      request: {
        body: {
          content: {
            'application/json': {
              schema: updateCustomSettingsSchema,
            },
          },
        },
      },
      responses: {
        200: {
          description: 'Custom settings updated',
          content: {
            'application/json': {
              schema: z.object({
                success: z.boolean(),
                message: z.string(),
              }),
            },
          },
        },
        400: {
          description: 'Invalid input',
          content: {
            'application/json': {
              schema: errorResponseSchema,
            },
          },
        },
        401: {
          description: 'Unauthorized',
          content: {
            'application/json': {
              schema: errorResponseSchema,
            },
          },
        },
      },
    }),
    async (c) => {
      try {
        const user = c.get('user');
        const userId = user.id;
        const tenantId = getTenantId(c);
        const data = await c.req.json();
        
        // Validate request data
        const validationResult = updateCustomSettingsSchema.safeParse(data);
        if (!validationResult.success) {
          return c.json({
            success: false,
            message: 'Invalid input',
            errors: validationResult.error.errors,
          }, 400);
        }
        
        const { customSettings } = validationResult.data;
        
        // Update custom settings
        const success = await userPreferencesService.updateCustomSettings(
          userId, 
          customSettings,
          tenantId
        );
        
        if (!success) {
          return c.json({
            success: false,
            message: 'Failed to update custom settings',
          }, 500);
        }
        
        return c.json({
          success: true,
          message: 'Custom settings updated',
        });
      } catch (error) {
        logger.error('Error updating custom settings', {
          error: error instanceof Error ? error.message : 'Unknown error',
          stack: error instanceof Error ? error.stack : undefined,
          tenantId: getTenantId(c)
        });
        
        throw new HTTPException(500, { message: 'Failed to update custom settings' });
      }
    }
  ); 