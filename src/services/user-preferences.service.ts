import { db } from "../db";
import { userPreferences } from "../db/schema";
import { eq, and, or, isNull } from "drizzle-orm";
import { logger } from "../utils/observability/logger";
import type { UserPreference, NewUserPreference } from "../db/schema";

/**
 * Get user preferences
 */
export async function getUserPreferences(
  userId: string,
  tenantId?: string,
): Promise<UserPreference | null> {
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
              isNull(userPreferences.tenantId),
            ),
          ),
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
      return createDefaultPreferences(userId, tenantId || null);
    }

    return preferences[0];
  } catch (error) {
    logger.error("Error getting user preferences", {
      error: error instanceof Error ? error.message : "Unknown error",
      stack: error instanceof Error ? error.stack : undefined,
      userId,
      tenantId,
    });
    return null;
  }
}

/**
 * Create default preferences for a user
 */
export async function createDefaultPreferences(
  userId: string,
  tenantId: string | null = null,
): Promise<UserPreference | null> {
  try {
    const newPreferences: NewUserPreference = {
      userId,
      tenantId,
      theme: "light",
      language: "en",
      timezone: "UTC",
      dateFormat: "YYYY-MM-DD",
      timeFormat: "HH:mm:ss",
      notifications: {},
      accessibility: {},
      customSettings: {},
    };

    const [preferences] = await db
      .insert(userPreferences)
      .values(newPreferences)
      .returning();

    return preferences || null;
  } catch (error) {
    logger.error("Error creating default user preferences", {
      error: error instanceof Error ? error.message : "Unknown error",
      stack: error instanceof Error ? error.stack : undefined,
      userId,
      tenantId,
    });
    return null;
  }
}

/**
 * Update user preferences
 */
export async function updateUserPreferences(
  userId: string,
  data: Partial<
    Omit<UserPreference, "id" | "userId" | "createdAt" | "updatedAt">
  >,
  tenantId?: string,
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
            eq(userPreferences.tenantId, tenantId),
          ),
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
      const defaultData: Partial<NewUserPreference> = {
        theme: "light",
        language: "en",
        timezone: "UTC",
        dateFormat: "YYYY-MM-DD",
        timeFormat: "HH:mm:ss",
        notifications: {},
        accessibility: {},
        customSettings: {},
      };

      const [preferences] = await db
        .insert(userPreferences)
        .values({
          userId,
          tenantId: tenantId ?? null,
          ...defaultData,
          ...data,
          updatedAt: new Date(),
        })
        .returning();

      return preferences || null;
    }

    // Update existing preferences
    let updateResult;

    if (tenantId !== undefined) {
      updateResult = await db
        .update(userPreferences)
        .set({
          ...data,
          updatedAt: new Date(),
        })
        .where(
          and(
            eq(userPreferences.userId, userId),
            eq(userPreferences.tenantId, tenantId),
          ),
        )
        .returning();
    } else {
      updateResult = await db
        .update(userPreferences)
        .set({
          ...data,
          updatedAt: new Date(),
        })
        .where(eq(userPreferences.userId, userId))
        .returning();
    }

    return updateResult[0] || null;
  } catch (error) {
    logger.error("Error updating user preferences", {
      error: error instanceof Error ? error.message : "Unknown error",
      stack: error instanceof Error ? error.stack : undefined,
      userId,
      tenantId,
    });
    return null;
  }
}

/**
 * Set default tenant for user
 */
export async function setDefaultTenant(
  userId: string,
  defaultTenantId: string | null,
  currentTenantId?: string,
): Promise<boolean> {
  try {
    let existingPreferences;

    if (currentTenantId !== undefined) {
      existingPreferences = await db
        .select()
        .from(userPreferences)
        .where(
          and(
            eq(userPreferences.userId, userId),
            eq(userPreferences.tenantId, currentTenantId),
          ),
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
      await createDefaultPreferences(userId, currentTenantId || null);

      // Update default tenant
      if (currentTenantId !== undefined) {
        await db
          .update(userPreferences)
          .set({ defaultTenantId })
          .where(
            and(
              eq(userPreferences.userId, userId),
              eq(userPreferences.tenantId, currentTenantId),
            ),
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
              eq(userPreferences.tenantId, currentTenantId),
            ),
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
    logger.error("Error setting default tenant", {
      error: error instanceof Error ? error.message : "Unknown error",
      stack: error instanceof Error ? error.stack : undefined,
      userId,
      defaultTenantId,
      currentTenantId,
    });
    return false;
  }
}

/**
 * Update theme
 */
export async function updateTheme(
  userId: string,
  theme: string,
  tenantId?: string,
): Promise<UserPreference | null> {
  try {
    const result = await updateUserPreferences(userId, { theme }, tenantId);
    return result;
  } catch (error) {
    logger.error("Error updating theme", {
      error: error instanceof Error ? error.message : "Unknown error",
      stack: error instanceof Error ? error.stack : undefined,
      userId,
      theme,
      tenantId,
    });
    return null;
  }
}

/**
 * Update language
 */
export async function updateLanguage(
  userId: string,
  language: string,
  tenantId?: string,
): Promise<UserPreference | null> {
  try {
    const result = await updateUserPreferences(userId, { language }, tenantId);
    return result;
  } catch (error) {
    logger.error("Error updating language", {
      error: error instanceof Error ? error.message : "Unknown error",
      stack: error instanceof Error ? error.stack : undefined,
      userId,
      language,
      tenantId,
    });
    return null;
  }
}

/**
 * Update timezone
 */
export async function updateTimezone(
  userId: string,
  timezone: string,
  tenantId?: string,
): Promise<UserPreference | null> {
  try {
    const result = await updateUserPreferences(userId, { timezone }, tenantId);
    return result;
  } catch (error) {
    logger.error("Error updating timezone", {
      error: error instanceof Error ? error.message : "Unknown error",
      stack: error instanceof Error ? error.stack : undefined,
      userId,
      timezone,
      tenantId,
    });
    return null;
  }
}

/**
 * Update date and time formats
 */
export async function updateDateTimeFormats(
  userId: string,
  dateFormat: string,
  timeFormat: string,
  tenantId?: string,
): Promise<UserPreference | null> {
  try {
    const result = await updateUserPreferences(
      userId,
      { dateFormat, timeFormat },
      tenantId,
    );
    return result;
  } catch (error) {
    logger.error("Error updating date and time formats", {
      error: error instanceof Error ? error.message : "Unknown error",
      stack: error instanceof Error ? error.stack : undefined,
      userId,
      dateFormat,
      timeFormat,
      tenantId,
    });
    return null;
  }
}

/**
 * Update accessibility settings
 */
export async function updateAccessibilitySettings(
  userId: string,
  accessibilitySettings: Record<string, any>,
  tenantId?: string,
): Promise<UserPreference | null> {
  try {
    const result = await updateUserPreferences(
      userId,
      { accessibility: accessibilitySettings },
      tenantId,
    );
    return result;
  } catch (error) {
    logger.error("Error updating accessibility settings", {
      error: error instanceof Error ? error.message : "Unknown error",
      stack: error instanceof Error ? error.stack : undefined,
      userId,
      tenantId,
    });
    return null;
  }
}

/**
 * Update custom settings
 */
export async function updateCustomSettings(
  userId: string,
  customSettings: Record<string, any>,
  tenantId?: string,
): Promise<UserPreference | null> {
  try {
    const result = await updateUserPreferences(
      userId,
      { customSettings },
      tenantId,
    );
    return result;
  } catch (error) {
    logger.error("Error updating custom settings", {
      error: error instanceof Error ? error.message : "Unknown error",
      stack: error instanceof Error ? error.stack : undefined,
      userId,
      tenantId,
    });
    return null;
  }
}
