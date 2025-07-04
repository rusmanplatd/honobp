import { OpenAPIHono, createRoute } from "@hono/zod-openapi";
import {
  authenticate as authMiddleware,
  hasPermission as permissionMiddleware,
} from "../middlewares/auth";
import {
  requireActiveTenantMiddleware,
  trackTenantUsageMiddleware,
} from "../middlewares/tenant";
import * as tenantController from "../controllers/tenant.controller";
import { z } from "zod";
// Import schemas from schema files
import {
  tenantSchema,
  tenantResponseSchema,
  tenantsResponseSchema,
  tenantHierarchyResponseSchema,
  errorResponseSchema,
  createTenantSchema,
  updateTenantSchema,
  successResponseSchema,
  addUserToTenantSchema,
  userTenantParamSchema,
  userTenantResponseSchema,
  tenantAnalyticsResponseSchema,
  bulkCreateTenantsSchema,
  bulkOperationResponseSchema,
  archiveRestoreResponseSchema,
} from "../schemas/tenant.schema";

// Define schemas for OpenAPI documentation
// All schemas moved to controller

const router = new OpenAPIHono();

// Apply authentication middleware to all routes
router.use("/*", authMiddleware());

// Apply permission middleware to specific routes
router.use("/", permissionMiddleware("manage-tenants"));

// Apply active tenant middleware to specific endpoints
router.use("/:id/settings", requireActiveTenantMiddleware());
router.use("/:id/metadata", requireActiveTenantMiddleware());
router.use("/:id/branding", requireActiveTenantMiddleware());

// Apply usage tracking to all tenant routes
router.use("/*", trackTenantUsageMiddleware());

// Get all tenants
router.openapi(
  createRoute({
    method: "get",
    path: "/",
    tags: ["Tenants"],
    summary: "Get all tenants",
    description: "Returns all tenants the user has access to",
    responses: {
      200: {
        description: "Tenants retrieved successfully",
        content: {
          "application/json": {
            schema: tenantsResponseSchema,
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
    security: [{ bearerAuth: [] }],
  }),
  tenantController.getAllTenants,
);

// Get tenant by ID
router.openapi(
  createRoute({
    method: "get",
    path: "/:id",
    tags: ["Tenants"],
    summary: "Get tenant by ID",
    description: "Returns a tenant by ID",
    request: {
      params: z.object({
        id: z.string().length(26),
      }),
    },
    responses: {
      200: {
        description: "Tenant retrieved successfully",
        content: {
          "application/json": {
            schema: tenantResponseSchema,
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
      404: {
        description: "Tenant not found",
        content: {
          "application/json": {
            schema: errorResponseSchema,
          },
        },
      },
    },
    security: [{ bearerAuth: [] }],
  }),
  tenantController.getTenantById,
);

// Add user to tenant
router.use("/:id/users", permissionMiddleware("tenant:manage-users"));
router.openapi(
  createRoute({
    method: "post",
    path: "/{id}/users",
    tags: ["Tenants"],
    summary: "Add user to tenant",
    description: "Adds a user to a tenant with specified role and permissions",
    security: [{ bearerAuth: [] }],
    request: {
      params: z.object({
        id: z.string().min(1, "Tenant ID is required"),
      }),
      body: {
        content: {
          "application/json": {
            schema: addUserToTenantSchema,
          },
        },
      },
    },
    responses: {
      200: {
        description: "User added to tenant successfully",
        content: {
          "application/json": {
            schema: userTenantResponseSchema,
          },
        },
      },
      400: {
        description: "Validation error",
        content: {
          "application/json": {
            schema: errorResponseSchema,
          },
        },
      },
      404: {
        description: "Tenant or user not found",
        content: {
          "application/json": {
            schema: errorResponseSchema,
          },
        },
      },
      500: {
        description: "Server error",
        content: {
          "application/json": {
            schema: errorResponseSchema,
          },
        },
      },
    },
  }),
  tenantController.addUserToTenant,
);

// Remove user from tenant
router.use("/:id/users/:userId", permissionMiddleware("tenant:manage-users"));
router.openapi(
  createRoute({
    method: "delete",
    path: "/{id}/users/{userId}",
    tags: ["Tenants"],
    summary: "Remove user from tenant",
    description: "Removes a user from a tenant",
    security: [{ bearerAuth: [] }],
    request: {
      params: userTenantParamSchema,
    },
    responses: {
      200: {
        description: "User removed from tenant successfully",
        content: {
          "application/json": {
            schema: userTenantResponseSchema,
          },
        },
      },
      404: {
        description: "Tenant or user not found",
        content: {
          "application/json": {
            schema: errorResponseSchema,
          },
        },
      },
      500: {
        description: "Server error",
        content: {
          "application/json": {
            schema: errorResponseSchema,
          },
        },
      },
    },
  }),
  tenantController.removeUserFromTenant,
);

// Set user's primary tenant
router.use(
  "/:id/users/:userId/primary",
  permissionMiddleware("tenant:manage-users"),
);
router.openapi(
  createRoute({
    method: "put",
    path: "/{id}/users/{userId}/primary",
    tags: ["Tenants"],
    summary: "Set user's primary tenant",
    description: "Sets a tenant as the primary tenant for a user",
    security: [{ bearerAuth: [] }],
    request: {
      params: userTenantParamSchema,
    },
    responses: {
      200: {
        description: "Primary tenant set successfully",
        content: {
          "application/json": {
            schema: userTenantResponseSchema,
          },
        },
      },
      404: {
        description: "Tenant or user not found",
        content: {
          "application/json": {
            schema: errorResponseSchema,
          },
        },
      },
      500: {
        description: "Server error",
        content: {
          "application/json": {
            schema: errorResponseSchema,
          },
        },
      },
    },
  }),
  tenantController.setUserPrimaryTenant,
);

// Create new tenant
router.openapi(
  createRoute({
    method: "post",
    path: "/",
    tags: ["Tenants"],
    summary: "Create a new tenant",
    security: [{ bearerAuth: [] }],
    request: {
      body: {
        content: {
          "application/json": {
            schema: createTenantSchema,
          },
        },
      },
    },
    responses: {
      201: {
        description: "Tenant created successfully",
        content: {
          "application/json": {
            schema: tenantResponseSchema,
          },
        },
      },
      400: {
        description: "Validation error",
        content: {
          "application/json": {
            schema: errorResponseSchema,
          },
        },
      },
      500: {
        description: "Server error",
        content: {
          "application/json": {
            schema: errorResponseSchema,
          },
        },
      },
    },
  }),
  async (c) => {
    return tenantController.createTenant(c);
  },
);

// Update tenant
router.openapi(
  createRoute({
    method: "put",
    path: "/:id",
    tags: ["Tenants"],
    summary: "Update a tenant",
    security: [{ bearerAuth: [] }],
    parameters: [
      {
        name: "id",
        in: "path",
        required: true,
        schema: {
          type: "string",
          minLength: 26,
          maxLength: 26,
        },
      },
    ],
    request: {
      body: {
        content: {
          "application/json": {
            schema: updateTenantSchema,
          },
        },
      },
    },
    responses: {
      200: {
        description: "Tenant updated successfully",
        content: {
          "application/json": {
            schema: tenantResponseSchema,
          },
        },
      },
      400: {
        description: "Validation error",
        content: {
          "application/json": {
            schema: errorResponseSchema,
          },
        },
      },
      404: {
        description: "Tenant not found",
        content: {
          "application/json": {
            schema: errorResponseSchema,
          },
        },
      },
      500: {
        description: "Server error",
        content: {
          "application/json": {
            schema: errorResponseSchema,
          },
        },
      },
    },
  }),
  async (c) => {
    return tenantController.updateTenant(c);
  },
);

// Delete tenant
router.openapi(
  createRoute({
    method: "delete",
    path: "/:id",
    tags: ["Tenants"],
    summary: "Delete a tenant",
    security: [{ bearerAuth: [] }],
    parameters: [
      {
        name: "id",
        in: "path",
        required: true,
        schema: {
          type: "string",
          minLength: 26,
          maxLength: 26,
        },
      },
    ],
    responses: {
      200: {
        description: "Tenant deleted successfully",
        content: {
          "application/json": {
            schema: successResponseSchema,
          },
        },
      },
      400: {
        description: "Invalid tenant ID",
        content: {
          "application/json": {
            schema: errorResponseSchema,
          },
        },
      },
      404: {
        description: "Tenant not found",
        content: {
          "application/json": {
            schema: errorResponseSchema,
          },
        },
      },
      500: {
        description: "Server error",
        content: {
          "application/json": {
            schema: errorResponseSchema,
          },
        },
      },
    },
  }),
  async (c) => {
    return tenantController.deleteTenant(c);
  },
);

// Get tenant children
router.openapi(
  createRoute({
    method: "get",
    path: "/:id/children",
    tags: ["Tenants"],
    summary: "Get tenant children",
    security: [{ bearerAuth: [] }],
    parameters: [
      {
        name: "id",
        in: "path",
        required: true,
        schema: {
          type: "string",
          minLength: 26,
          maxLength: 26,
        },
      },
    ],
    responses: {
      200: {
        description: "List of child tenants",
        content: {
          "application/json": {
            schema: tenantsResponseSchema,
          },
        },
      },
      404: {
        description: "Tenant not found",
        content: {
          "application/json": {
            schema: errorResponseSchema,
          },
        },
      },
      500: {
        description: "Server error",
        content: {
          "application/json": {
            schema: errorResponseSchema,
          },
        },
      },
    },
  }),
  async (c) => {
    return tenantController.getTenantChildren(c);
  },
);

// Get tenant ancestors
router.openapi(
  createRoute({
    method: "get",
    path: "/:id/ancestors",
    tags: ["Tenants"],
    summary: "Get tenant ancestors",
    security: [{ bearerAuth: [] }],
    parameters: [
      {
        name: "id",
        in: "path",
        required: true,
        schema: {
          type: "string",
          minLength: 26,
          maxLength: 26,
        },
      },
    ],
    responses: {
      200: {
        description: "List of ancestor tenants",
        content: {
          "application/json": {
            schema: tenantsResponseSchema,
          },
        },
      },
      404: {
        description: "Tenant not found",
        content: {
          "application/json": {
            schema: errorResponseSchema,
          },
        },
      },
      500: {
        description: "Server error",
        content: {
          "application/json": {
            schema: errorResponseSchema,
          },
        },
      },
    },
  }),
  async (c) => {
    return tenantController.getTenantAncestors(c);
  },
);

// Get tenant tree
router.openapi(
  createRoute({
    method: "get",
    path: "/:id/tree",
    tags: ["Tenants"],
    summary: "Get tenant hierarchy tree",
    security: [{ bearerAuth: [] }],
    parameters: [
      {
        name: "id",
        in: "path",
        required: true,
        schema: {
          type: "string",
          minLength: 26,
          maxLength: 26,
        },
      },
    ],
    responses: {
      200: {
        description: "Tenant hierarchy tree",
        content: {
          "application/json": {
            schema: tenantHierarchyResponseSchema,
          },
        },
      },
      404: {
        description: "Tenant not found",
        content: {
          "application/json": {
            schema: errorResponseSchema,
          },
        },
      },
      500: {
        description: "Server error",
        content: {
          "application/json": {
            schema: errorResponseSchema,
          },
        },
      },
    },
  }),
  async (c) => {
    return tenantController.getTenantTree(c);
  },
);

// Get root tenants
router.openapi(
  createRoute({
    method: "get",
    path: "/roots",
    tags: ["Tenants"],
    summary: "Get root tenants (tenants without parents)",
    security: [{ bearerAuth: [] }],
    responses: {
      200: {
        description: "List of root tenants",
        content: {
          "application/json": {
            schema: tenantsResponseSchema,
          },
        },
      },
      500: {
        description: "Server error",
        content: {
          "application/json": {
            schema: errorResponseSchema,
          },
        },
      },
    },
  }),
  async (c) => {
    return tenantController.getRootTenants(c);
  },
);

// Get current tenant
router.openapi(
  createRoute({
    method: "get",
    path: "/current",
    tags: ["Tenants"],
    summary: "Get current tenant",
    description: "Returns the current tenant based on the user context",
    responses: {
      200: {
        description: "Current tenant retrieved successfully",
        content: {
          "application/json": {
            schema: tenantResponseSchema,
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
      404: {
        description: "Current tenant not found",
        content: {
          "application/json": {
            schema: errorResponseSchema,
          },
        },
      },
    },
    security: [{ bearerAuth: [] }],
  }),
  tenantController.getCurrentTenant,
);

// Get tenant analytics
router.openapi(
  createRoute({
    method: "get",
    path: "/{id}/analytics",
    tags: ["Tenants"],
    summary: "Get tenant analytics",
    description:
      "Returns analytics data for a tenant including usage, growth, and timeline",
    security: [{ bearerAuth: [] }],
    request: {
      params: z.object({
        id: z.string().min(1, "Tenant ID is required"),
      }),
    },
    responses: {
      200: {
        description: "Tenant analytics retrieved successfully",
        content: {
          "application/json": {
            schema: tenantAnalyticsResponseSchema,
          },
        },
      },
      404: {
        description: "Tenant not found",
        content: {
          "application/json": {
            schema: errorResponseSchema,
          },
        },
      },
      500: {
        description: "Server error",
        content: {
          "application/json": {
            schema: errorResponseSchema,
          },
        },
      },
    },
  }),
  tenantController.getTenantAnalytics,
);

// Bulk operations
router.openapi(
  createRoute({
    method: "post",
    path: "/bulk",
    tags: ["Tenants"],
    summary: "Bulk create tenants",
    description: "Creates multiple tenants in a single operation",
    security: [{ bearerAuth: [] }],
    request: {
      body: {
        content: {
          "application/json": {
            schema: bulkCreateTenantsSchema,
          },
        },
      },
    },
    responses: {
      200: {
        description: "Tenants created successfully",
        content: {
          "application/json": {
            schema: bulkOperationResponseSchema,
          },
        },
      },
      400: {
        description: "Validation error",
        content: {
          "application/json": {
            schema: errorResponseSchema,
          },
        },
      },
      500: {
        description: "Server error",
        content: {
          "application/json": {
            schema: errorResponseSchema,
          },
        },
      },
    },
  }),
  tenantController.bulkCreateTenants,
);

// Archive and restore operations
router.openapi(
  createRoute({
    method: "patch",
    path: "/{id}/archive",
    tags: ["Tenants"],
    summary: "Archive tenant",
    description: "Archives a tenant, making it inactive but preserving data",
    security: [{ bearerAuth: [] }],
    request: {
      params: z.object({
        id: z.string().min(1, "Tenant ID is required"),
      }),
    },
    responses: {
      200: {
        description: "Tenant archived successfully",
        content: {
          "application/json": {
            schema: archiveRestoreResponseSchema,
          },
        },
      },
      404: {
        description: "Tenant not found",
        content: {
          "application/json": {
            schema: errorResponseSchema,
          },
        },
      },
      500: {
        description: "Server error",
        content: {
          "application/json": {
            schema: errorResponseSchema,
          },
        },
      },
    },
  }),
  tenantController.archiveTenant,
);

router.openapi(
  createRoute({
    method: "patch",
    path: "/{id}/restore",
    tags: ["Tenants"],
    summary: "Restore tenant",
    description: "Restores an archived tenant, making it active again",
    security: [{ bearerAuth: [] }],
    request: {
      params: z.object({
        id: z.string().min(1, "Tenant ID is required"),
      }),
    },
    responses: {
      200: {
        description: "Tenant restored successfully",
        content: {
          "application/json": {
            schema: archiveRestoreResponseSchema,
          },
        },
      },
      404: {
        description: "Tenant not found",
        content: {
          "application/json": {
            schema: errorResponseSchema,
          },
        },
      },
      500: {
        description: "Server error",
        content: {
          "application/json": {
            schema: errorResponseSchema,
          },
        },
      },
    },
  }),
  tenantController.restoreTenant,
);

export default router;
