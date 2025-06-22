import type { Context } from 'hono';
import { OpenAPIHono, createRoute } from '@hono/zod-openapi';
import { z } from 'zod';
import { HTTPException } from 'hono/http-exception';
import { UserPreferencesService } from '../services/user-preferences.service';
import { logger } from '../utils/observability/logger';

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
        
        const preferences = await userPreferencesService.getUserPreferences(userId);
        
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
          validData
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
        const success = await userPreferencesService.updateTheme(userId, theme);
        
        if (!success) {
          return c.json({
            success: false,
            message: 'Failed to update theme',
          }, 500);
        }
        
        return c.json({
          success: true,
          message: 'Theme updated successfully',
        });
      } catch (error) {
        logger.error('Error updating theme', {
          error: error instanceof Error ? error.message : 'Unknown error',
          stack: error instanceof Error ? error.stack : undefined,
        });
        
        throw new HTTPException(500, { message: 'Failed to update theme' });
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
        
        // If tenantId is not null, verify user belongs to this tenant
        if (tenantId !== null && !user.tenantIds.includes(tenantId)) {
          return c.json({
            success: false,
            message: 'You do not have access to this tenant',
          }, 403);
        }
        
        // Set default tenant
        const success = await userPreferencesService.setDefaultTenant(userId, tenantId);
        
        if (!success) {
          return c.json({
            success: false,
            message: 'Failed to set default tenant',
          }, 500);
        }
        
        return c.json({
          success: true,
          message: 'Default tenant updated successfully',
        });
      } catch (error) {
        logger.error('Error setting default tenant', {
          error: error instanceof Error ? error.message : 'Unknown error',
          stack: error instanceof Error ? error.stack : undefined,
        });
        
        throw new HTTPException(500, { message: 'Failed to set default tenant' });
      }
    }
  ); 