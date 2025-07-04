import { z } from "zod";
import { RoleSchema, PermissionSchema } from "../utils/openapi";

export const roleSchema = RoleSchema.extend({
  permissions: z.array(z.string()).optional(),
  inheritsFrom: z.array(z.string()).optional(),
});

export const roleResponseSchema = z.object({
  role: roleSchema,
});

export const rolesResponseSchema = z.object({
  roles: z.array(roleSchema),
});

export const permissionSchema = PermissionSchema;

// Create role validation schema
export const createRoleSchema = z.object({
  name: z.string().min(2).max(50),
  description: z.string().optional(),
  inheritsFrom: z.array(z.string()).optional(),
  permissions: z.array(z.string()).optional(),
});

// Update role validation schema
export const updateRoleSchema = z.object({
  name: z.string().min(2).max(50).optional(),
  description: z.string().optional().nullable(),
  permissions: z.array(z.string()).optional(),
  inheritsFrom: z.array(z.string()).optional(),
});

export const errorResponseSchema = z.object({
  error: z.string(),
});

// Additional schemas for missing operations
export const roleIdParamSchema = z.object({
  id: z.string().transform((val) => parseInt(val, 10)),
});

export const permissionIdParamSchema = z.object({
  id: z.string().transform((val) => parseInt(val, 10)),
  permissionId: z.string(),
});

export const permissionsResponseSchema = z.object({
  success: z.boolean(),
  permissions: z.array(permissionSchema),
});

export const createRoleFromTemplateSchema = z.object({
  templateName: z.string().min(1),
  roleName: z.string().min(2).max(50),
  description: z.string().optional(),
});

export const roleHierarchySchema: z.ZodType<{
  id: number;
  name: string;
  description: string | null;
  children?: any[];
  permissions?: string[];
}> = z
  .object({
    id: z.number(),
    name: z.string(),
    description: z.string().nullable(),
    children: z
      .array(
        z
          .lazy(() => roleHierarchySchema)
          .openapi({
            type: "array",
            items: { $ref: "#/components/schemas/RoleHierarchy" },
          }),
      )
      .optional(),
    permissions: z.array(z.string()).optional(),
  })
  .openapi("RoleHierarchy", {
    type: "object",
    properties: {
      id: { type: "number" },
      name: { type: "string" },
      description: { type: "string", nullable: true },
      children: {
        type: "array",
        items: { $ref: "#/components/schemas/RoleHierarchy" },
      },
      permissions: {
        type: "array",
        items: { type: "string" },
      },
    },
    required: ["id", "name", "description"],
  });

export const roleHierarchyResponseSchema = z.object({
  success: z.boolean(),
  hierarchy: z.array(roleHierarchySchema),
});

export const roleHierarchyDiagramResponseSchema = z.object({
  success: z.boolean(),
  diagram: z.string(),
});

export const rolesWithInheritanceResponseSchema = z.object({
  success: z.boolean(),
  roles: z.array(
    z.object({
      id: z.number(),
      name: z.string(),
      description: z.string().nullable(),
      directPermissions: z.array(z.string()),
      inheritedPermissions: z.array(z.string()),
      allPermissions: z.array(z.string()),
      inheritsFrom: z.array(z.string()),
    }),
  ),
});

export const bulkAddPermissionsSchema = z.object({
  permissionIds: z.array(z.string()),
});

export const bulkCreateRolesSchema = z.object({
  roles: z.array(createRoleSchema),
});

export const bulkOperationResponseSchema = z.object({
  success: z.boolean(),
  created: z.number(),
  failed: z.number(),
  errors: z.array(z.string()).optional(),
});

export const successResponseSchema = z.object({
  success: z.boolean(),
  message: z.string(),
});
