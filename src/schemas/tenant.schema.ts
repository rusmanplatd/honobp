import { z } from "zod";

// Basic tenant schema
export const tenantSchema = z.object({
  id: z.string().optional(),
  name: z.string().min(1, "Name is required"),
  domain: z.string().min(1, "Domain is required"),
  status: z.enum(["active", "inactive", "suspended"]).default("active"),
  settings: z.string().nullable().optional(),
  metadata: z.record(z.unknown()).nullable().optional(),
  branding: z.record(z.unknown()).nullable().optional(),
  usageQuota: z.number().optional(),
  plan: z.string().optional(),
  parentId: z.string().nullable().optional(),
  inheritSettings: z.boolean().optional(),
  createdAt: z.date().optional(),
  updatedAt: z.date().optional(),
  createdBy: z.string().optional(),
  updatedBy: z.string().optional(),
});

// Create tenant schema
export const createTenantSchema = tenantSchema.omit({
  id: true,
  createdAt: true,
  updatedAt: true,
  createdBy: true,
  updatedBy: true,
});

// Update tenant schema
export const updateTenantSchema = tenantSchema.partial().omit({
  id: true,
  createdAt: true,
  updatedAt: true,
  createdBy: true,
  updatedBy: true,
});

// Tenant ID parameter schema
export const tenantIdParamSchema = z.object({
  id: z.string().min(1, "Tenant ID is required"),
});

// Bulk create tenants schema
export const bulkCreateTenantsSchema = z.object({
  tenants: z.array(createTenantSchema),
});

// Bulk update tenants schema
export const bulkUpdateTenantsSchema = z.object({
  tenants: z.array(
    z.object({
      id: z.string().min(1, "Tenant ID is required"),
      data: updateTenantSchema,
    }),
  ),
});

// Bulk delete tenants schema
export const bulkDeleteTenantsSchema = z.object({
  tenantIds: z.array(z.string().min(1, "Tenant ID is required")),
});

// Tenant settings schema
export const tenantSettingsSchema = z.object({
  features: z.record(z.boolean()).optional(),
  limits: z.record(z.number()).optional(),
  preferences: z.record(z.unknown()).optional(),
  notifications: z.record(z.boolean()).optional(),
  security: z
    .object({
      mfaRequired: z.boolean().optional(),
      passwordPolicy: z
        .object({
          minLength: z.number().optional(),
          requireSpecialChars: z.boolean().optional(),
          requireNumbers: z.boolean().optional(),
          requireUppercase: z.boolean().optional(),
          requireLowercase: z.boolean().optional(),
          expiryDays: z.number().optional(),
        })
        .optional(),
    })
    .optional(),
});

// Tenant theme schema
export const tenantThemeSchema = z.object({
  primaryColor: z.string().optional(),
  secondaryColor: z.string().optional(),
  accentColor: z.string().optional(),
  logo: z.string().optional(),
  favicon: z.string().optional(),
  darkMode: z.boolean().optional(),
  customCss: z.string().optional(),
  fonts: z
    .object({
      heading: z.string().optional(),
      body: z.string().optional(),
    })
    .optional(),
  loginPageBackground: z.string().optional(),
});

// Tenant stats schema
export const tenantStatsSchema = z.object({
  id: z.string(),
  name: z.string(),
  domain: z.string().optional(),
  plan: z.string().optional(),
  status: z.string(),
  createdAt: z.string().or(z.date()),
  updatedAt: z.string().or(z.date()),
  users: z.object({
    total: z.number(),
    active: z.number(),
    inactive: z.number(),
  }),
  storage: z.object({
    total: z.number(),
    used: z.number(),
    available: z.number(),
  }),
  apiUsage: z.object({
    total: z.number(),
    used: z.number(),
    remaining: z.number(),
  }),
  lastActivity: z.string().or(z.date()),
});

// Tenant hierarchy node schema - using proper recursive type
type TenantHierarchyNodeType = {
  id: string;
  name: string;
  domain?: string;
  status: string;
  children?: TenantHierarchyNodeType[];
};

export const tenantHierarchyNodeSchema: z.ZodType<TenantHierarchyNodeType> = z
  .lazy(() =>
    z.object({
      id: z.string(),
      name: z.string(),
      domain: z.string().optional(),
      status: z.string(),
      children: z.array(tenantHierarchyNodeSchema).optional(),
    }),
  )
  .openapi("TenantHierarchyNode", {
    type: "object",
    properties: {
      id: { type: "string" },
      name: { type: "string" },
      domain: { type: "string" },
      status: { type: "string" },
      children: {
        type: "array",
        items: { $ref: "#/components/schemas/TenantHierarchyNode" },
      },
    },
    required: ["id", "name", "status"],
  });

// Response schemas
export const tenantResponseSchema = z.object({
  success: z.boolean(),
  data: tenantSchema,
});

export const tenantsResponseSchema = z.object({
  success: z.boolean(),
  data: z.array(tenantSchema),
  pagination: z
    .object({
      page: z.number(),
      limit: z.number(),
      total: z.number(),
      totalPages: z.number(),
    })
    .optional(),
});

export const tenantHierarchyResponseSchema = z.object({
  success: z.boolean(),
  data: z.array(tenantHierarchyNodeSchema),
});

export const errorResponseSchema = z.object({
  success: z.boolean(),
  message: z.string(),
});

export const successResponseSchema = z.object({
  success: z.boolean(),
  message: z.string().optional(),
  data: z.unknown().optional(),
});

// User management schemas
export const addUserToTenantSchema = z.object({
  userId: z.string().min(1, "User ID is required"),
  role: z.string().optional(),
  permissions: z.array(z.string()).optional(),
});

export const userTenantParamSchema = z.object({
  id: z.string().min(1, "Tenant ID is required"),
  userId: z.string().min(1, "User ID is required"),
});

export const userTenantResponseSchema = z.object({
  success: z.boolean(),
  message: z.string(),
  data: z
    .object({
      userId: z.string(),
      tenantId: z.string(),
      role: z.string().optional(),
      isPrimary: z.boolean(),
      addedAt: z.string().or(z.date()),
    })
    .optional(),
});

// Analytics schemas
export const tenantAnalyticsResponseSchema = z.object({
  success: z.boolean(),
  data: z.object({
    overview: z.object({
      totalUsers: z.number(),
      activeUsers: z.number(),
      totalSessions: z.number(),
      avgSessionDuration: z.number(),
    }),
    usage: z.object({
      apiCalls: z.number(),
      storageUsed: z.number(),
      bandwidthUsed: z.number(),
    }),
    growth: z.object({
      userGrowth: z.number(),
      sessionGrowth: z.number(),
      usageGrowth: z.number(),
    }),
    timeline: z.array(
      z.object({
        date: z.string(),
        users: z.number(),
        sessions: z.number(),
        apiCalls: z.number(),
      }),
    ),
  }),
});

// Bulk operations schemas
export const bulkOperationResponseSchema = z.object({
  success: z.boolean(),
  message: z.string(),
  data: z.object({
    processed: z.number(),
    successful: z.number(),
    failed: z.number(),
    errors: z
      .array(
        z.object({
          id: z.string().optional(),
          error: z.string(),
        }),
      )
      .optional(),
  }),
});

// Archive/restore schemas
export const archiveRestoreResponseSchema = z.object({
  success: z.boolean(),
  message: z.string(),
  data: z
    .object({
      tenantId: z.string(),
      action: z.enum(["archived", "restored"]),
      timestamp: z.string().or(z.date()),
    })
    .optional(),
});
