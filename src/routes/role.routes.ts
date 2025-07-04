import { OpenAPIHono, createRoute } from "@hono/zod-openapi";
import {
  getAllRoles,
  getRoleById,
  createRole,
  updateRole,
  deleteRole,
  getRolePermissions,
  addPermissionToRole,
  removePermissionFromRole,
} from "../controllers/role.controller";

// Import schemas from schema files
import {
  roleResponseSchema,
  rolesResponseSchema,
  createRoleSchema,
  updateRoleSchema,
  errorResponseSchema,
  roleIdParamSchema,
  permissionsResponseSchema,
  successResponseSchema,
} from "../schemas/role.schema";
import { authenticate } from "../middlewares/auth";
import { z } from "zod";

const router = new OpenAPIHono();

// Apply authentication middleware to all routes
router.use("/*", authenticate);

// Get all roles
router.openapi(
  createRoute({
    method: "get",
    path: "/",
    tags: ["Roles"],
    summary: "Get all roles",
    description: "Returns all roles",
    responses: {
      200: {
        description: "Roles retrieved successfully",
        content: {
          "application/json": {
            schema: rolesResponseSchema,
          },
        },
      },
    },
    security: [{ bearerAuth: [] }],
  }),
  getAllRoles,
);

// Get role by ID
router.openapi(
  createRoute({
    method: "get",
    path: "/{id}",
    tags: ["Roles"],
    summary: "Get role by ID",
    description: "Returns a role by ID",
    request: {
      params: roleIdParamSchema,
    },
    responses: {
      200: {
        description: "Role retrieved successfully",
        content: {
          "application/json": {
            schema: roleResponseSchema,
          },
        },
      },
      404: {
        description: "Role not found",
        content: {
          "application/json": {
            schema: errorResponseSchema,
          },
        },
      },
    },
    security: [{ bearerAuth: [] }],
  }),
  getRoleById,
);

// Create role
router.openapi(
  createRoute({
    method: "post",
    path: "/",
    tags: ["Roles"],
    summary: "Create role",
    description: "Creates a new role",
    request: {
      body: {
        content: {
          "application/json": {
            schema: createRoleSchema,
          },
        },
      },
    },
    responses: {
      201: {
        description: "Role created successfully",
        content: {
          "application/json": {
            schema: roleResponseSchema,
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
    },
    security: [{ bearerAuth: [] }],
  }),
  createRole,
);

// Update role
router.openapi(
  createRoute({
    method: "put",
    path: "/{id}",
    tags: ["Roles"],
    summary: "Update role",
    description: "Updates an existing role",
    request: {
      params: roleIdParamSchema,
      body: {
        content: {
          "application/json": {
            schema: updateRoleSchema,
          },
        },
      },
    },
    responses: {
      200: {
        description: "Role updated successfully",
        content: {
          "application/json": {
            schema: roleResponseSchema,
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
      404: {
        description: "Role not found",
        content: {
          "application/json": {
            schema: errorResponseSchema,
          },
        },
      },
    },
    security: [{ bearerAuth: [] }],
  }),
  updateRole,
);

// Delete role
router.openapi(
  createRoute({
    method: "delete",
    path: "/{id}",
    tags: ["Roles"],
    summary: "Delete role",
    description: "Deletes a role",
    request: {
      params: roleIdParamSchema,
    },
    responses: {
      200: {
        description: "Role deleted successfully",
        content: {
          "application/json": {
            schema: successResponseSchema,
          },
        },
      },
      400: {
        description: "Cannot delete role",
        content: {
          "application/json": {
            schema: errorResponseSchema,
          },
        },
      },
      404: {
        description: "Role not found",
        content: {
          "application/json": {
            schema: errorResponseSchema,
          },
        },
      },
    },
    security: [{ bearerAuth: [] }],
  }),
  deleteRole,
);

// Get role permissions
router.openapi(
  createRoute({
    method: "get",
    path: "/{id}/permissions",
    tags: ["Roles"],
    summary: "Get role permissions",
    description: "Returns all permissions for a role",
    request: {
      params: roleIdParamSchema,
    },
    responses: {
      200: {
        description: "Role permissions retrieved successfully",
        content: {
          "application/json": {
            schema: permissionsResponseSchema,
          },
        },
      },
      404: {
        description: "Role not found",
        content: {
          "application/json": {
            schema: errorResponseSchema,
          },
        },
      },
    },
    security: [{ bearerAuth: [] }],
  }),
  getRolePermissions,
);

// Add permission to role
router.openapi(
  createRoute({
    method: "post",
    path: "/{id}/permissions",
    tags: ["Roles"],
    summary: "Add permission to role",
    description: "Adds a permission to a role",
    request: {
      params: roleIdParamSchema,
      body: {
        content: {
          "application/json": {
            schema: z.object({
              permissionId: z.string(),
            }),
          },
        },
      },
    },
    responses: {
      200: {
        description: "Permission added to role successfully",
        content: {
          "application/json": {
            schema: successResponseSchema,
          },
        },
      },
      400: {
        description: "Invalid input or permission already assigned",
        content: {
          "application/json": {
            schema: errorResponseSchema,
          },
        },
      },
      404: {
        description: "Role or permission not found",
        content: {
          "application/json": {
            schema: errorResponseSchema,
          },
        },
      },
    },
    security: [{ bearerAuth: [] }],
  }),
  addPermissionToRole,
);

// Remove permission from role
router.openapi(
  createRoute({
    method: "delete",
    path: "/{id}/permissions",
    tags: ["Roles"],
    summary: "Remove permission from role",
    description: "Removes a permission from a role",
    request: {
      params: roleIdParamSchema,
      body: {
        content: {
          "application/json": {
            schema: z.object({
              permissionId: z.string(),
            }),
          },
        },
      },
    },
    responses: {
      200: {
        description: "Permission removed from role successfully",
        content: {
          "application/json": {
            schema: successResponseSchema,
          },
        },
      },
      400: {
        description: "Invalid input or permission not assigned",
        content: {
          "application/json": {
            schema: errorResponseSchema,
          },
        },
      },
      404: {
        description: "Role or permission not found",
        content: {
          "application/json": {
            schema: errorResponseSchema,
          },
        },
      },
    },
    security: [{ bearerAuth: [] }],
  }),
  removePermissionFromRole,
);

export default router;
