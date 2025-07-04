import { OpenAPIHono } from "@hono/zod-openapi";
import { createRoute } from "../utils/routeTemplate";
import * as userController from "../controllers/user.controller";
import { authMiddleware } from "../middlewares/auth";
import { tenantMiddleware } from "../middlewares/tenant";
import { permissionMiddleware } from "../middlewares/permission";
import { z } from "zod";
import {
  userSchema,
  userResponseSchema,
  usersResponseSchema,
  errorResponseSchema,
  userIdParamSchema,
  createUserSchema,
  bulkCreateUsersSchema,
  updateUserSchema,
  bulkUpdateUsersSchema,
  bulkDeleteUsersSchema,
  assignRolesSchema,
  checkPermissionsSchema,
  roleIdParamSchema,
  successResponseSchema,
  permissionCheckResponseSchema,
  addUserToTenantsSchema,
  removeUserFromTenantsSchema,
  setPrimaryTenantSchema,
  getUserTenantsSchema,
  getUsersByTenantSchema,
  updateUserTenantSettingsSchema,
} from "../schemas/user.schema";

const app = new OpenAPIHono();

// Query schema for getAllUsers
const getAllUsersQuerySchema = z.object({
  page: z.coerce.number().int().min(1).default(1),
  limit: z.coerce.number().int().min(1).max(100).default(20),
  sortBy: z.string().default("createdAt"),
  sortOrder: z.enum(["asc", "desc"]).default("desc"),
  q: z.string().optional(),
  roles: z.string().optional(),
});

// Query schema for getUsersWithActivity
const getUsersWithActivityQuerySchema = z.object({
  page: z.coerce.number().int().min(1).default(1),
  limit: z.coerce.number().int().min(1).max(100).default(20),
  sortBy: z.string().default("activityScore"),
  sortOrder: z.enum(["asc", "desc"]).default("desc"),
});

// Params and query schema for getUsersByTenant
const getUsersByTenantParamsSchema = z.object({
  tenantId: z.string(),
});

const getUsersByTenantQuerySchema = z.object({
  page: z.coerce.number().int().min(1).default(1),
  limit: z.coerce.number().int().min(1).max(100).default(20),
  status: z.string().optional(),
  search: z.string().optional(),
});

// Get all users
app.openapi(
  createRoute({
    method: "get",
    path: "/",
    tags: ["Users"],
    summary: "Get all users",
    description:
      "Returns a list of all users with pagination, filtering and sorting options",
    security: [{ bearerAuth: [] }],
    request: {
      query: getAllUsersQuerySchema,
    },
    responses: {
      200: {
        description: "List of users",
        content: {
          "application/json": {
            schema: usersResponseSchema,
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
  authMiddleware(),
  tenantMiddleware(),
  permissionMiddleware("users:read"),
  userController.getAllUsers,
);

// Get user by ID
app.openapi(
  createRoute({
    method: "get",
    path: "/{id}",
    tags: ["Users"],
    summary: "Get user by ID",
    description: "Returns a single user by ID",
    security: [{ bearerAuth: [] }],
    request: {
      params: userIdParamSchema,
    },
    responses: {
      200: {
        description: "User found",
        content: {
          "application/json": {
            schema: userResponseSchema,
          },
        },
      },
      404: {
        description: "User not found",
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
  authMiddleware(),
  tenantMiddleware(),
  permissionMiddleware("users:read"),
  userController.getUserById,
);

// Create a new user
app.openapi(
  createRoute({
    method: "post",
    path: "/",
    tags: ["Users"],
    summary: "Create a new user",
    description: "Creates a new user and returns the created user",
    security: [{ bearerAuth: [] }],
    request: {
      body: {
        content: {
          "application/json": {
            schema: createUserSchema,
          },
        },
      },
    },
    responses: {
      201: {
        description: "User created",
        content: {
          "application/json": {
            schema: userResponseSchema,
          },
        },
      },
      400: {
        description: "Bad request",
        content: {
          "application/json": {
            schema: errorResponseSchema,
          },
        },
      },
      409: {
        description: "Email already in use",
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
  authMiddleware(),
  tenantMiddleware(),
  permissionMiddleware("users:create"),
  userController.createUser,
);

// Bulk create users
app.openapi(
  createRoute({
    method: "post",
    path: "/bulk",
    tags: ["Users"],
    summary: "Bulk create users",
    description: "Creates multiple users in a single request",
    security: [{ bearerAuth: [] }],
    request: {
      body: {
        content: {
          "application/json": {
            schema: bulkCreateUsersSchema,
          },
        },
      },
    },
    responses: {
      200: {
        description: "Users created",
        content: {
          "application/json": {
            schema: successResponseSchema,
          },
        },
      },
      400: {
        description: "Bad request",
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
  authMiddleware(),
  tenantMiddleware(),
  permissionMiddleware("users:create"),
  userController.bulkCreateUsers,
);

// Update a user
app.openapi(
  createRoute({
    method: "put",
    path: "/{id}",
    tags: ["Users"],
    summary: "Update a user",
    description: "Updates an existing user and returns the updated user",
    security: [{ bearerAuth: [] }],
    request: {
      params: userIdParamSchema,
      body: {
        content: {
          "application/json": {
            schema: updateUserSchema,
          },
        },
      },
    },
    responses: {
      200: {
        description: "User updated",
        content: {
          "application/json": {
            schema: userResponseSchema,
          },
        },
      },
      400: {
        description: "Bad request",
        content: {
          "application/json": {
            schema: errorResponseSchema,
          },
        },
      },
      404: {
        description: "User not found",
        content: {
          "application/json": {
            schema: errorResponseSchema,
          },
        },
      },
      409: {
        description: "Email already in use",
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
  authMiddleware(),
  tenantMiddleware(),
  permissionMiddleware("users:update"),
  userController.updateUser,
);

// Bulk update users
app.openapi(
  createRoute({
    method: "put",
    path: "/bulk",
    tags: ["Users"],
    summary: "Bulk update users",
    description: "Updates multiple users in a single request",
    security: [{ bearerAuth: [] }],
    request: {
      body: {
        content: {
          "application/json": {
            schema: bulkUpdateUsersSchema,
          },
        },
      },
    },
    responses: {
      200: {
        description: "Users updated",
        content: {
          "application/json": {
            schema: successResponseSchema,
          },
        },
      },
      400: {
        description: "Bad request",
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
  authMiddleware(),
  tenantMiddleware(),
  permissionMiddleware("users:update"),
  userController.bulkUpdateUsers,
);

// Delete a user
app.openapi(
  createRoute({
    method: "delete",
    path: "/{id}",
    tags: ["Users"],
    summary: "Delete a user",
    description: "Deletes an existing user",
    security: [{ bearerAuth: [] }],
    request: {
      params: userIdParamSchema,
    },
    responses: {
      200: {
        description: "User deleted",
        content: {
          "application/json": {
            schema: successResponseSchema,
          },
        },
      },
      404: {
        description: "User not found",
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
  authMiddleware(),
  tenantMiddleware(),
  permissionMiddleware("users:delete"),
  userController.deleteUser,
);

// Bulk delete users
app.openapi(
  createRoute({
    method: "delete",
    path: "/bulk",
    tags: ["Users"],
    summary: "Bulk delete users",
    description: "Deletes multiple users in a single request",
    security: [{ bearerAuth: [] }],
    request: {
      body: {
        content: {
          "application/json": {
            schema: bulkDeleteUsersSchema,
          },
        },
      },
    },
    responses: {
      200: {
        description: "Users deleted",
        content: {
          "application/json": {
            schema: successResponseSchema,
          },
        },
      },
      400: {
        description: "Bad request",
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
  authMiddleware(),
  tenantMiddleware(),
  permissionMiddleware("users:delete"),
  userController.bulkDeleteUsers,
);

// Get current user
app.openapi(
  createRoute({
    method: "get",
    path: "/me",
    tags: ["Users"],
    summary: "Get current user",
    description: "Returns the currently authenticated user",
    security: [{ bearerAuth: [] }],
    responses: {
      200: {
        description: "Current user",
        content: {
          "application/json": {
            schema: userResponseSchema,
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
  authMiddleware(),
  userController.getCurrentUser,
);

// Assign roles to a user
app.openapi(
  createRoute({
    method: "post",
    path: "/{id}/roles",
    tags: ["Users"],
    summary: "Assign roles to a user",
    description: "Assigns roles to an existing user",
    security: [{ bearerAuth: [] }],
    request: {
      params: userIdParamSchema,
      body: {
        content: {
          "application/json": {
            schema: assignRolesSchema,
          },
        },
      },
    },
    responses: {
      200: {
        description: "Roles assigned",
        content: {
          "application/json": {
            schema: successResponseSchema,
          },
        },
      },
      400: {
        description: "Bad request",
        content: {
          "application/json": {
            schema: errorResponseSchema,
          },
        },
      },
      404: {
        description: "User not found",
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
  authMiddleware(),
  tenantMiddleware(),
  permissionMiddleware("users:update"),
  userController.assignRolesToUser,
);

// Check user permissions
app.openapi(
  createRoute({
    method: "post",
    path: "/{id}/permissions/check",
    tags: ["Users"],
    summary: "Check user permissions",
    description: "Checks if a user has specific permissions",
    security: [{ bearerAuth: [] }],
    request: {
      params: userIdParamSchema,
      body: {
        content: {
          "application/json": {
            schema: checkPermissionsSchema,
          },
        },
      },
    },
    responses: {
      200: {
        description: "Permission check result",
        content: {
          "application/json": {
            schema: permissionCheckResponseSchema,
          },
        },
      },
      400: {
        description: "Bad request",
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
  authMiddleware(),
  tenantMiddleware(),
  permissionMiddleware("permissions:read"),
  userController.checkUserPermissions,
);

// Get users by role
app.openapi(
  createRoute({
    method: "get",
    path: "/by-role/{roleId}",
    tags: ["Users"],
    summary: "Get users by role",
    description: "Returns users that have a specific role",
    security: [{ bearerAuth: [] }],
    request: {
      params: roleIdParamSchema,
    },
    responses: {
      200: {
        description: "List of users",
        content: {
          "application/json": {
            schema: usersResponseSchema,
          },
        },
      },
      400: {
        description: "Bad request",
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
  authMiddleware(),
  tenantMiddleware(),
  permissionMiddleware("users:read"),
  userController.getUsersByRole,
);

// Get user analytics
app.openapi(
  createRoute({
    method: "get",
    path: "/analytics",
    tags: ["Users"],
    summary: "Get user analytics",
    description: "Returns analytics data for users",
    security: [{ bearerAuth: [] }],
    responses: {
      200: {
        description: "User analytics data",
        content: {
          "application/json": {
            schema: successResponseSchema,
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
  authMiddleware(),
  tenantMiddleware(),
  permissionMiddleware("users:read"),
  userController.getUserAnalytics,
);

// Get users with activity data
app.openapi(
  createRoute({
    method: "get",
    path: "/activity",
    tags: ["Users"],
    summary: "Get users with activity data",
    description: "Returns users with their activity scores and data",
    security: [{ bearerAuth: [] }],
    request: {
      query: getUsersWithActivityQuerySchema,
    },
    responses: {
      200: {
        description: "Users with activity data",
        content: {
          "application/json": {
            schema: successResponseSchema,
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
  authMiddleware(),
  tenantMiddleware(),
  permissionMiddleware("users:read"),
  userController.getUsersWithActivity,
);

// Bulk update user status
app.openapi(
  createRoute({
    method: "put",
    path: "/bulk/status",
    tags: ["Users"],
    summary: "Bulk update user status",
    description: "Updates the status of multiple users in a single request",
    security: [{ bearerAuth: [] }],
    request: {
      body: {
        content: {
          "application/json": {
            schema: {
              type: "object",
              properties: {
                userIds: {
                  type: "array",
                  items: { type: "string" },
                  description: "Array of user IDs",
                },
                status: {
                  type: "boolean",
                  description:
                    "Status to set (true for active, false for inactive)",
                },
              },
              required: ["userIds", "status"],
            },
          },
        },
      },
    },
    responses: {
      200: {
        description: "Status updated",
        content: {
          "application/json": {
            schema: successResponseSchema,
          },
        },
      },
      400: {
        description: "Bad request",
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
  authMiddleware(),
  tenantMiddleware(),
  permissionMiddleware("users:update"),
  userController.bulkUpdateUserStatus,
);

// Multi-tenant user operations

// Add user to tenants
app.openapi(
  createRoute({
    method: "post",
    path: "/{id}/tenants",
    tags: ["Users", "Tenants"],
    summary: "Add user to tenants",
    description: "Adds a user to multiple tenants",
    security: [{ bearerAuth: [] }],
    request: {
      params: userIdParamSchema,
      body: {
        content: {
          "application/json": {
            schema: addUserToTenantsSchema,
          },
        },
      },
    },
    responses: {
      200: {
        description: "User added to tenants",
        content: {
          "application/json": {
            schema: successResponseSchema,
          },
        },
      },
      400: {
        description: "Bad request",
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
  authMiddleware(),
  permissionMiddleware("tenants:manage"),
  userController.addUserToTenants,
);

// Remove user from tenants
app.openapi(
  createRoute({
    method: "delete",
    path: "/{id}/tenants",
    tags: ["Users", "Tenants"],
    summary: "Remove user from tenants",
    description: "Removes a user from multiple tenants",
    security: [{ bearerAuth: [] }],
    request: {
      params: userIdParamSchema,
      body: {
        content: {
          "application/json": {
            schema: removeUserFromTenantsSchema,
          },
        },
      },
    },
    responses: {
      200: {
        description: "User removed from tenants",
        content: {
          "application/json": {
            schema: successResponseSchema,
          },
        },
      },
      400: {
        description: "Bad request",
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
  authMiddleware(),
  permissionMiddleware("tenants:manage"),
  userController.removeUserFromTenants,
);

// Set primary tenant for user
app.openapi(
  createRoute({
    method: "put",
    path: "/{id}/tenants/primary",
    tags: ["Users", "Tenants"],
    summary: "Set primary tenant for user",
    description: "Sets the primary tenant for a user",
    security: [{ bearerAuth: [] }],
    request: {
      params: userIdParamSchema,
      body: {
        content: {
          "application/json": {
            schema: setPrimaryTenantSchema,
          },
        },
      },
    },
    responses: {
      200: {
        description: "Primary tenant set",
        content: {
          "application/json": {
            schema: successResponseSchema,
          },
        },
      },
      400: {
        description: "Bad request",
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
  authMiddleware(),
  permissionMiddleware("tenants:manage"),
  userController.setPrimaryTenant,
);

// Get user tenants
app.openapi(
  createRoute({
    method: "get",
    path: "/{id}/tenants",
    tags: ["Users", "Tenants"],
    summary: "Get user tenants",
    description: "Returns all tenants a user belongs to",
    security: [{ bearerAuth: [] }],
    request: {
      params: userIdParamSchema,
    },
    responses: {
      200: {
        description: "User tenants",
        content: {
          "application/json": {
            schema: getUserTenantsSchema,
          },
        },
      },
      400: {
        description: "Bad request",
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
  authMiddleware(),
  permissionMiddleware("tenants:read"),
  userController.getUserTenants,
);

// Get users by tenant
app.openapi(
  createRoute({
    method: "get",
    path: "/by-tenant/{tenantId}",
    tags: ["Users", "Tenants"],
    summary: "Get users by tenant",
    description: "Returns all users that belong to a specific tenant",
    security: [{ bearerAuth: [] }],
    request: {
      params: getUsersByTenantParamsSchema,
      query: getUsersByTenantQuerySchema,
    },
    responses: {
      200: {
        description: "Users by tenant",
        content: {
          "application/json": {
            schema: getUsersByTenantSchema,
          },
        },
      },
      400: {
        description: "Bad request",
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
  authMiddleware(),
  permissionMiddleware("users:read"),
  userController.getUsersByTenant,
);

// Update user tenant settings
app.openapi(
  createRoute({
    method: "put",
    path: "/{id}/tenants/settings",
    tags: ["Users", "Tenants"],
    summary: "Update user tenant settings",
    description: "Updates settings for a specific tenant for a user",
    security: [{ bearerAuth: [] }],
    request: {
      params: userIdParamSchema,
      body: {
        content: {
          "application/json": {
            schema: updateUserTenantSettingsSchema,
          },
        },
      },
    },
    responses: {
      200: {
        description: "Tenant settings updated",
        content: {
          "application/json": {
            schema: successResponseSchema,
          },
        },
      },
      400: {
        description: "Bad request",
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
  authMiddleware(),
  permissionMiddleware("tenants:manage"),
  userController.updateUserTenantSettings,
);

export default app;
