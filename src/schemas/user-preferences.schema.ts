import { z } from 'zod';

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