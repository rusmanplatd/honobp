import { OpenAPIHono, createRoute } from "@hono/zod-openapi";
import { z } from "zod";
import {
  getUserPreferences,
  updateUserPreferences,
  updateTheme,
  updateLanguage,
  updateTimezone,
  updateDateTimeFormats,
  updateAccessibility,
  updateCustomSettings,
  setDefaultTenant,
} from "../controllers/user-preferences.controller";
import {
  updatePreferencesSchema,
  updateThemeSchema,
  updateLanguageSchema,
  updateTimezoneSchema,
  updateDateTimeFormatsSchema,
  updateAccessibilitySchema,
  updateCustomSettingsSchema,
  setDefaultTenantSchema,
  userPreferenceResponseSchema,
  errorResponseSchema,
} from "../schemas/user-preferences.schema";
import { authMiddleware } from "../middlewares/auth";
import { tenantMiddleware } from "../middlewares/tenant";

// Create router
const router = new OpenAPIHono();

// Apply auth middleware to all routes
router.use("*", authMiddleware());

// Apply tenant middleware to all routes
router.use("*", tenantMiddleware());

// Get user preferences
router.openapi(
  createRoute({
    method: "get",
    path: "/",
    tags: ["User Preferences"],
    summary: "Get user preferences",
    description: "Returns the preferences of the authenticated user",
    security: [{ bearerAuth: [] }],
    responses: {
      200: {
        description: "User preferences",
        content: {
          "application/json": {
            schema: userPreferenceResponseSchema,
          },
        },
      },
      401: {
        description: "Unauthorized",
        content: {
          "application/json": {
            schema: errorResponseSchema,
          },
        },
      },
    },
  }),
  getUserPreferences,
);

// Update user preferences
router.openapi(
  createRoute({
    method: "put",
    path: "/",
    tags: ["User Preferences"],
    summary: "Update user preferences",
    description: "Updates the preferences of the authenticated user",
    security: [{ bearerAuth: [] }],
    request: {
      body: {
        content: {
          "application/json": {
            schema: updatePreferencesSchema,
          },
        },
      },
    },
    responses: {
      200: {
        description: "User preferences updated",
        content: {
          "application/json": {
            schema: userPreferenceResponseSchema,
          },
        },
      },
      400: {
        description: "Invalid input",
        content: {
          "application/json": {
            schema: errorResponseSchema,
          },
        },
      },
      401: {
        description: "Unauthorized",
        content: {
          "application/json": {
            schema: errorResponseSchema,
          },
        },
      },
    },
  }),
  updateUserPreferences,
);

// Update theme
router.openapi(
  createRoute({
    method: "put",
    path: "/theme",
    tags: ["User Preferences"],
    summary: "Update theme",
    description: "Updates the theme preference of the authenticated user",
    security: [{ bearerAuth: [] }],
    request: {
      body: {
        content: {
          "application/json": {
            schema: updateThemeSchema,
          },
        },
      },
    },
    responses: {
      200: {
        description: "Theme updated",
        content: {
          "application/json": {
            schema: userPreferenceResponseSchema,
          },
        },
      },
      400: {
        description: "Invalid input",
        content: {
          "application/json": {
            schema: errorResponseSchema,
          },
        },
      },
      401: {
        description: "Unauthorized",
        content: {
          "application/json": {
            schema: errorResponseSchema,
          },
        },
      },
    },
  }),
  updateTheme,
);

// Update language
router.openapi(
  createRoute({
    method: "put",
    path: "/language",
    tags: ["User Preferences"],
    summary: "Update language",
    description: "Updates the language preference of the authenticated user",
    security: [{ bearerAuth: [] }],
    request: {
      body: {
        content: {
          "application/json": {
            schema: updateLanguageSchema,
          },
        },
      },
    },
    responses: {
      200: {
        description: "Language updated",
        content: {
          "application/json": {
            schema: userPreferenceResponseSchema,
          },
        },
      },
      400: {
        description: "Invalid input",
        content: {
          "application/json": {
            schema: errorResponseSchema,
          },
        },
      },
      401: {
        description: "Unauthorized",
        content: {
          "application/json": {
            schema: errorResponseSchema,
          },
        },
      },
    },
  }),
  updateLanguage,
);

// Update timezone
router.openapi(
  createRoute({
    method: "put",
    path: "/timezone",
    tags: ["User Preferences"],
    summary: "Update timezone",
    description: "Updates the timezone preference of the authenticated user",
    security: [{ bearerAuth: [] }],
    request: {
      body: {
        content: {
          "application/json": {
            schema: updateTimezoneSchema,
          },
        },
      },
    },
    responses: {
      200: {
        description: "Timezone updated",
        content: {
          "application/json": {
            schema: userPreferenceResponseSchema,
          },
        },
      },
      400: {
        description: "Invalid input",
        content: {
          "application/json": {
            schema: errorResponseSchema,
          },
        },
      },
      401: {
        description: "Unauthorized",
        content: {
          "application/json": {
            schema: errorResponseSchema,
          },
        },
      },
    },
  }),
  updateTimezone,
);

// Update date/time formats
router.openapi(
  createRoute({
    method: "put",
    path: "/datetime-formats",
    tags: ["User Preferences"],
    summary: "Update date/time formats",
    description: "Updates the date/time formats of the authenticated user",
    security: [{ bearerAuth: [] }],
    request: {
      body: {
        content: {
          "application/json": {
            schema: updateDateTimeFormatsSchema,
          },
        },
      },
    },
    responses: {
      200: {
        description: "Date/time formats updated",
        content: {
          "application/json": {
            schema: userPreferenceResponseSchema,
          },
        },
      },
      400: {
        description: "Invalid input",
        content: {
          "application/json": {
            schema: errorResponseSchema,
          },
        },
      },
      401: {
        description: "Unauthorized",
        content: {
          "application/json": {
            schema: errorResponseSchema,
          },
        },
      },
    },
  }),
  updateDateTimeFormats,
);

// Update accessibility settings
router.openapi(
  createRoute({
    method: "put",
    path: "/accessibility",
    tags: ["User Preferences"],
    summary: "Update accessibility settings",
    description: "Updates the accessibility settings of the authenticated user",
    security: [{ bearerAuth: [] }],
    request: {
      body: {
        content: {
          "application/json": {
            schema: updateAccessibilitySchema,
          },
        },
      },
    },
    responses: {
      200: {
        description: "Accessibility settings updated",
        content: {
          "application/json": {
            schema: userPreferenceResponseSchema,
          },
        },
      },
      400: {
        description: "Invalid input",
        content: {
          "application/json": {
            schema: errorResponseSchema,
          },
        },
      },
      401: {
        description: "Unauthorized",
        content: {
          "application/json": {
            schema: errorResponseSchema,
          },
        },
      },
    },
  }),
  updateAccessibility,
);

// Update custom settings
router.openapi(
  createRoute({
    method: "put",
    path: "/custom-settings",
    tags: ["User Preferences"],
    summary: "Update custom settings",
    description: "Updates the custom settings of the authenticated user",
    security: [{ bearerAuth: [] }],
    request: {
      body: {
        content: {
          "application/json": {
            schema: updateCustomSettingsSchema,
          },
        },
      },
    },
    responses: {
      200: {
        description: "Custom settings updated",
        content: {
          "application/json": {
            schema: userPreferenceResponseSchema,
          },
        },
      },
      400: {
        description: "Invalid input",
        content: {
          "application/json": {
            schema: errorResponseSchema,
          },
        },
      },
      401: {
        description: "Unauthorized",
        content: {
          "application/json": {
            schema: errorResponseSchema,
          },
        },
      },
    },
  }),
  updateCustomSettings,
);

// Set default tenant
router.openapi(
  createRoute({
    method: "put",
    path: "/default-tenant",
    tags: ["User Preferences"],
    summary: "Set default tenant",
    description: "Sets the default tenant for the authenticated user",
    security: [{ bearerAuth: [] }],
    request: {
      body: {
        content: {
          "application/json": {
            schema: setDefaultTenantSchema,
          },
        },
      },
    },
    responses: {
      200: {
        description: "Default tenant updated",
        content: {
          "application/json": {
            schema: userPreferenceResponseSchema,
          },
        },
      },
      400: {
        description: "Invalid input",
        content: {
          "application/json": {
            schema: errorResponseSchema,
          },
        },
      },
      401: {
        description: "Unauthorized",
        content: {
          "application/json": {
            schema: errorResponseSchema,
          },
        },
      },
    },
  }),
  setDefaultTenant,
);

export default router;
