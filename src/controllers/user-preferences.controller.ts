import type { Context } from "hono";
import * as userPreferencesService from "../services/user-preferences.service";
import { logger } from "../utils/observability/logger";
import { getTenantId } from "../utils/tenantUtils";
import type { UserPreference } from "../db/schema";
import { validateRequestAndThrow } from "../utils/validator";
import {
  updatePreferencesSchema,
  updateThemeSchema,
  updateLanguageSchema,
  updateTimezoneSchema,
  updateDateTimeFormatsSchema,
  updateAccessibilitySchema,
  updateCustomSettingsSchema,
  setDefaultTenantSchema,
  userPreferenceSchema,
  userPreferenceResponseSchema,
  errorResponseSchema,
} from "../schemas/user-preferences.schema";
import {
  successResponse,
  errorResponse,
  badRequestResponse,
  handleControllerError,
} from "../utils/responseUtils";

/**
 * Get user preferences
 */
export async function getUserPreferences(c: Context) {
  try {
    const user = c.get("user");
    const userId = user.id;
    const tenantId = getTenantId(c);

    const preferences = await userPreferencesService.getUserPreferences(
      userId,
      tenantId,
    );

    if (!preferences) {
      return errorResponse(c, "Failed to get preferences", 500);
    }

    return successResponse(c, preferences);
  } catch (error) {
    return handleControllerError(c, error, "user preferences");
  }
}

/**
 * Update user preferences
 */
export async function updateUserPreferences(c: Context) {
  try {
    const user = c.get("user");
    const userId = user.id;
    const tenantId = getTenantId(c);

    const data = await validateRequestAndThrow(c, updatePreferencesSchema);

    // Update preferences
    const updatedPreferences =
      await userPreferencesService.updateUserPreferences(
        userId,
        data,
        tenantId,
      );

    if (!updatedPreferences) {
      return errorResponse(c, "Failed to update preferences", 500);
    }

    return successResponse(c, updatedPreferences);
  } catch (error) {
    return handleControllerError(c, error, "user preferences update");
  }
}

/**
 * Update theme
 */
export async function updateTheme(c: Context) {
  try {
    const user = c.get("user");
    const userId = user.id;
    const tenantId = getTenantId(c);

    const { theme } = await validateRequestAndThrow(c, updateThemeSchema);

    // Update theme
    const updatedPreferences = await userPreferencesService.updateTheme(
      userId,
      theme,
      tenantId,
    );

    if (!updatedPreferences) {
      return errorResponse(c, "Failed to update theme", 500);
    }

    return successResponse(c, updatedPreferences);
  } catch (error) {
    return handleControllerError(c, error, "theme update");
  }
}

/**
 * Update language
 */
export async function updateLanguage(c: Context) {
  try {
    const user = c.get("user");
    const userId = user.id;
    const tenantId = getTenantId(c);

    const { language } = await validateRequestAndThrow(c, updateLanguageSchema);

    // Update language
    const updatedPreferences = await userPreferencesService.updateLanguage(
      userId,
      language,
      tenantId,
    );

    if (!updatedPreferences) {
      return errorResponse(c, "Failed to update language", 500);
    }

    return successResponse(c, updatedPreferences);
  } catch (error) {
    return handleControllerError(c, error, "language update");
  }
}

/**
 * Update timezone
 */
export async function updateTimezone(c: Context) {
  try {
    const user = c.get("user");
    const userId = user.id;
    const tenantId = getTenantId(c);

    const { timezone } = await validateRequestAndThrow(c, updateTimezoneSchema);

    // Update timezone
    const updatedPreferences = await userPreferencesService.updateTimezone(
      userId,
      timezone,
      tenantId,
    );

    if (!updatedPreferences) {
      return errorResponse(c, "Failed to update timezone", 500);
    }

    return successResponse(c, updatedPreferences);
  } catch (error) {
    return handleControllerError(c, error, "timezone update");
  }
}

/**
 * Update date and time formats
 */
export async function updateDateTimeFormats(c: Context) {
  try {
    const user = c.get("user");
    const userId = user.id;
    const tenantId = getTenantId(c);

    const { dateFormat, timeFormat } = await validateRequestAndThrow(
      c,
      updateDateTimeFormatsSchema,
    );

    // Update date and time formats
    const updatedPreferences =
      await userPreferencesService.updateDateTimeFormats(
        userId,
        dateFormat,
        timeFormat,
        tenantId,
      );

    if (!updatedPreferences) {
      return errorResponse(c, "Failed to update date and time formats", 500);
    }

    return successResponse(c, updatedPreferences);
  } catch (error) {
    return handleControllerError(c, error, "date and time formats update");
  }
}

/**
 * Update accessibility settings
 */
export async function updateAccessibility(c: Context) {
  try {
    const user = c.get("user");
    const userId = user.id;
    const tenantId = getTenantId(c);

    const { accessibility } = await validateRequestAndThrow(
      c,
      updateAccessibilitySchema,
    );

    // Update accessibility settings
    const updatedPreferences =
      await userPreferencesService.updateAccessibilitySettings(
        userId,
        accessibility,
        tenantId,
      );

    if (!updatedPreferences) {
      return errorResponse(c, "Failed to update accessibility settings", 500);
    }

    return successResponse(c, updatedPreferences);
  } catch (error) {
    return handleControllerError(c, error, "accessibility settings update");
  }
}

/**
 * Update custom settings
 */
export async function updateCustomSettings(c: Context) {
  try {
    const user = c.get("user");
    const userId = user.id;
    const tenantId = getTenantId(c);

    const { customSettings } = await validateRequestAndThrow(
      c,
      updateCustomSettingsSchema,
    );

    // Update custom settings
    const updatedPreferences =
      await userPreferencesService.updateUserPreferences(
        userId,
        { customSettings },
        tenantId,
      );

    if (!updatedPreferences) {
      return errorResponse(c, "Failed to update custom settings", 500);
    }

    return successResponse(c, updatedPreferences);
  } catch (error) {
    return handleControllerError(c, error, "custom settings update");
  }
}

/**
 * Set default tenant
 */
export async function setDefaultTenant(c: Context) {
  try {
    const user = c.get("user");
    const userId = user.id;
    const tenantId = getTenantId(c);

    const { tenantId: defaultTenantId } = await validateRequestAndThrow(
      c,
      setDefaultTenantSchema,
    );

    // Set default tenant
    const updatedPreferences =
      await userPreferencesService.updateUserPreferences(
        userId,
        { defaultTenantId },
        tenantId,
      );

    if (!updatedPreferences) {
      return errorResponse(c, "Failed to set default tenant", 500);
    }

    return successResponse(c, updatedPreferences);
  } catch (error) {
    return handleControllerError(c, error, "default tenant update");
  }
}
