import { OpenAPIHono, createRoute } from "@hono/zod-openapi";
import { z } from "zod";
import {
  getAllTenantFeatures,
  checkFeatureEnabled,
  setFeatureFlag,
  deleteFeatureFlag,
  setBulkFeatureFlags,
} from "../controllers/tenant-feature.controller";
import {
  featureFlagSchema,
  bulkFeatureFlagsSchema,
  tenantFeatureFlagResponseSchema,
  tenantFeatureFlagsResponseSchema,
  errorResponseSchema,
} from "../schemas/tenant-feature.schema";
import { authMiddleware } from "../middlewares/auth";
import { contextPermissionMiddleware } from "../middlewares/contextPermission";

const router = new OpenAPIHono();

// Apply auth middleware
router.use("*", authMiddleware());

// Get all feature flags for a tenant
router.use("/:tenantId/features", (c, next) => {
  return contextPermissionMiddleware("tenant.features.view", (ctx) => ({
    tenantId: parseInt(ctx.req.param("tenantId")),
    action: "view",
    resource: "tenant-features",
  }))(c, next);
});

// Get all feature flags for a tenant
router.openapi(
  createRoute({
    method: "get",
    path: "/:tenantId/features",
    tags: ["Tenant Features"],
    summary: "Get all feature flags for a tenant",
    description: "Returns all feature flags for a tenant",
    security: [{ bearerAuth: [] }],
    request: {
      params: z.object({
        tenantId: z.string().transform((val) => parseInt(val, 10)),
      }),
    },
    responses: {
      200: {
        description: "Feature flags retrieved successfully",
        content: {
          "application/json": {
            schema: tenantFeatureFlagsResponseSchema,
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
      403: {
        description: "Forbidden",
        content: {
          "application/json": {
            schema: errorResponseSchema,
          },
        },
      },
    },
  }),
  getAllTenantFeatures,
);

// Check if a feature is enabled
router.openapi(
  createRoute({
    method: "get",
    path: "/:tenantId/features/:featureKey",
    tags: ["Tenant Features"],
    summary: "Check if a feature is enabled",
    description: "Checks if a feature is enabled for a tenant",
    security: [{ bearerAuth: [] }],
    request: {
      params: z.object({
        tenantId: z.string().transform((val) => parseInt(val, 10)),
        featureKey: z.string(),
      }),
    },
    responses: {
      200: {
        description: "Feature status retrieved successfully",
        content: {
          "application/json": {
            schema: z.object({
              success: z.boolean(),
              enabled: z.boolean(),
              config: z.record(z.any()).nullable(),
            }),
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
      403: {
        description: "Forbidden",
        content: {
          "application/json": {
            schema: errorResponseSchema,
          },
        },
      },
    },
  }),
  checkFeatureEnabled,
);

// For write operations, require manage permission
router.use("/:tenantId/features/:featureKey", (c, next) => {
  if (c.req.method === "PUT" || c.req.method === "DELETE") {
    return contextPermissionMiddleware("tenant.features.manage", (ctx) => ({
      tenantId: parseInt(ctx.req.param("tenantId")),
      featureKey: ctx.req.param("featureKey"),
      action: c.req.method === "PUT" ? "update" : "delete",
      resource: "tenant-features",
    }))(c, next);
  }
  return next();
});

// Set feature flag
router.openapi(
  createRoute({
    method: "put",
    path: "/:tenantId/features/:featureKey",
    tags: ["Tenant Features"],
    summary: "Set feature flag",
    description: "Sets a feature flag for a tenant",
    security: [{ bearerAuth: [] }],
    request: {
      params: z.object({
        tenantId: z.string().transform((val) => parseInt(val, 10)),
        featureKey: z.string(),
      }),
      body: {
        content: {
          "application/json": {
            schema: featureFlagSchema,
          },
        },
      },
    },
    responses: {
      200: {
        description: "Feature flag set successfully",
        content: {
          "application/json": {
            schema: tenantFeatureFlagResponseSchema,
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
      403: {
        description: "Forbidden",
        content: {
          "application/json": {
            schema: errorResponseSchema,
          },
        },
      },
    },
  }),
  setFeatureFlag,
);

// Delete feature flag
router.openapi(
  createRoute({
    method: "delete",
    path: "/:tenantId/features/:featureKey",
    tags: ["Tenant Features"],
    summary: "Delete feature flag",
    description: "Deletes a feature flag for a tenant",
    security: [{ bearerAuth: [] }],
    request: {
      params: z.object({
        tenantId: z.string().transform((val) => parseInt(val, 10)),
        featureKey: z.string(),
      }),
    },
    responses: {
      200: {
        description: "Feature flag deleted successfully",
        content: {
          "application/json": {
            schema: z.object({
              success: z.boolean(),
              message: z.string(),
            }),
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
      403: {
        description: "Forbidden",
        content: {
          "application/json": {
            schema: errorResponseSchema,
          },
        },
      },
    },
  }),
  deleteFeatureFlag,
);

// Bulk set feature flags requires manage permission
router.use("/:tenantId/features", (c, next) => {
  if (c.req.method === "PUT") {
    return contextPermissionMiddleware("tenant.features.manage", (ctx) => ({
      tenantId: parseInt(ctx.req.param("tenantId")),
      action: "bulk-update",
      resource: "tenant-features",
    }))(c, next);
  }
  return next();
});

// Bulk set feature flags
router.openapi(
  createRoute({
    method: "put",
    path: "/:tenantId/features",
    tags: ["Tenant Features"],
    summary: "Bulk set feature flags",
    description: "Sets multiple feature flags for a tenant",
    security: [{ bearerAuth: [] }],
    request: {
      params: z.object({
        tenantId: z.string().transform((val) => parseInt(val, 10)),
      }),
      body: {
        content: {
          "application/json": {
            schema: bulkFeatureFlagsSchema,
          },
        },
      },
    },
    responses: {
      200: {
        description: "Feature flags set successfully",
        content: {
          "application/json": {
            schema: z.object({
              success: z.boolean(),
              data: z.array(z.any()),
            }),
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
      403: {
        description: "Forbidden",
        content: {
          "application/json": {
            schema: errorResponseSchema,
          },
        },
      },
    },
  }),
  setBulkFeatureFlags,
);

export default router;
