import { z } from "zod";
import { createRoute, OpenAPIHono } from "@hono/zod-openapi";

// Error schema
export const ErrorSchema = z.object({
  success: z.boolean().default(false),
  error: z.object({
    type: z.string(),
    message: z.string(),
    code: z.string().optional(),
    details: z.record(z.any()).optional(),
    path: z.string().optional(),
  }),
  requestId: z.string().optional(),
});

// Common schema for pagination
export const PaginationSchema = z.object({
  page: z.number().int().positive().default(1),
  limit: z.number().int().positive().max(100).default(10),
  totalItems: z.number().int().nonnegative().optional(),
  totalPages: z.number().int().nonnegative().optional(),
  hasNextPage: z.boolean().optional(),
  hasPrevPage: z.boolean().optional(),
});

// Common schema for audit fields
export const AuditFieldsSchema = z.object({
  createdAt: z.string().datetime(),
  updatedAt: z.string().datetime(),
  createdBy: z.string().length(26).nullable().optional(),
  updatedBy: z.string().length(26).nullable().optional(),
});

// User schema
export const UserSchema = z
  .object({
    id: z.string().length(26),
    name: z.string().min(1).max(100),
    email: z.string().email().max(255),
    emailVerified: z.boolean().default(false),
    active: z.boolean().default(true),
    avatarUrl: z.string().max(255).nullable().optional(),
    title: z.string().max(100).nullable().optional(),
    bio: z.string().nullable().optional(),
    phone: z.string().max(50).nullable().optional(),
    location: z.string().max(255).nullable().optional(),
    socialLinks: z.record(z.any()).optional(),
    skills: z.array(z.any()).optional(),
    preferredLanguage: z.string().max(10).optional(),
    preferredTimezone: z.string().max(50).optional(),
    externalId: z.string().max(255).nullable().optional(),
    externalProvider: z.string().max(50).nullable().optional(),
  })
  .merge(AuditFieldsSchema);

// Tenant schema
export const TenantSchema = z
  .object({
    id: z.string().length(26),
    name: z.string().min(1).max(255),
    domain: z.string().min(1).max(255),
    settings: z.string().optional(),
    status: z.string().max(50).default("active"),
    metadata: z.record(z.any()).optional(),
    branding: z.record(z.any()).optional(),
    usageQuota: z.number().int().nullable().optional(),
    usageCount: z.number().int().default(0).optional(),
    parentId: z.string().length(26).nullable().optional(),
    inheritSettings: z.boolean().default(true).optional(),
    lastActivityAt: z.string().datetime().optional(),
    expiresAt: z.string().datetime().nullable().optional(),
    tier: z.string().max(50).default("free").optional(),
    plan: z.string().max(50).nullable().optional(),
    industry: z.string().max(100).nullable().optional(),
    size: z.string().max(50).nullable().optional(),
    region: z.string().max(100).nullable().optional(),
  })
  .merge(AuditFieldsSchema);

// Role schema
export const RoleSchema = z
  .object({
    id: z.string().length(26),
    tenantId: z.string().length(26).nullable().optional(),
    name: z.string().min(1).max(100),
    description: z.string().nullable().optional(),
  })
  .merge(AuditFieldsSchema);

// Permission schema
export const PermissionSchema = z
  .object({
    id: z.string().length(26),
    tenantId: z.string().length(26).nullable().optional(),
    name: z.string().min(1).max(100),
    description: z.string().nullable().optional(),
  })
  .merge(AuditFieldsSchema);

// Permission Group schema
export const PermissionGroupSchema = z
  .object({
    id: z.string().length(26),
    tenantId: z.string().length(26).nullable().optional(),
    name: z.string().min(1).max(100),
    description: z.string().nullable().optional(),
    parentId: z.string().length(26).nullable().optional(),
    order: z.number().int().default(0).optional(),
  })
  .merge(AuditFieldsSchema);

// Permission Policy schema
export const PermissionPolicySchema = z
  .object({
    id: z.string().length(26),
    tenantId: z.string().length(26).nullable().optional(),
    name: z.string().min(1).max(100),
    description: z.string().nullable().optional(),
    active: z.boolean().default(true).optional(),
    priority: z.number().int().default(0).optional(),
    rules: z.array(
      z.object({
        resource: z.string(),
        action: z.string(),
        effect: z.enum(["allow", "deny"]),
        condition: z.record(z.any()).optional(),
      }),
    ),
  })
  .merge(AuditFieldsSchema);

// Conditional Permission schema
export const ConditionalPermissionSchema = z
  .object({
    id: z.string().length(26),
    tenantId: z.string().length(26).nullable().optional(),
    roleId: z.string().length(26),
    permissionId: z.string().length(26),
    condition: z.object({
      type: z.string(),
      field: z.string().optional(),
      operator: z.string().optional(),
      value: z.any().optional(),
      conditions: z.array(z.any()).optional(),
    }),
    description: z.string().nullable().optional(),
    active: z.boolean().default(true).optional(),
    priority: z.number().int().default(0).optional(),
  })
  .merge(AuditFieldsSchema);

// SSO Provider schema
export const SSOProviderSchema = z
  .object({
    id: z.string().length(26),
    tenantId: z.string().length(26),
    name: z.string().min(1).max(50),
    provider: z.string().min(1).max(50),
    clientId: z.string().min(1).max(255),
    clientSecret: z.string().min(1).max(255),
    configJson: z.string().default("{}").optional(),
    active: z.boolean().default(true).optional(),
    isOidc: z.boolean().default(false).optional(),
    issuerUrl: z.string().max(255).nullable().optional(),
    discoveryUrl: z.string().max(255).nullable().optional(),
    authorizationEndpoint: z.string().max(255).nullable().optional(),
    tokenEndpoint: z.string().max(255).nullable().optional(),
    userInfoEndpoint: z.string().max(255).nullable().optional(),
    jwksUri: z.string().max(255).nullable().optional(),
    endSessionEndpoint: z.string().max(255).nullable().optional(),
    deviceAuthorizationEndpoint: z.string().max(255).nullable().optional(),
    revocationEndpoint: z.string().max(255).nullable().optional(),
    supportedFlows: z
      .array(z.string())
      .default(["authorization_code"])
      .optional(),
  })
  .merge(AuditFieldsSchema);

// Notification schema
export const NotificationSchema = z
  .object({
    id: z.string().length(26),
    tenantId: z.string().length(26).nullable().optional(),
    userId: z.string().length(26),
    title: z.string().min(1).max(255),
    content: z.string(),
    type: z.string().max(50).optional(),
    priority: z.string().max(20).default("normal").optional(),
    status: z.string().max(20).default("unread").optional(),
    metadata: z.record(z.any()).default({}).optional(),
    readAt: z.string().datetime().nullable().optional(),
    expiresAt: z.string().datetime().nullable().optional(),
    scheduledAt: z.string().datetime().nullable().optional(),
    sentAt: z.string().datetime().nullable().optional(),
  })
  .merge(AuditFieldsSchema);

// Notification Channel schema
export const NotificationChannelSchema = z
  .object({
    id: z.string().length(26),
    tenantId: z.string().length(26).nullable().optional(),
    userId: z.string().length(26),
    channel: z.string().max(50),
    enabled: z.boolean().default(true).optional(),
    configuration: z.record(z.any()).default({}).optional(),
  })
  .merge(AuditFieldsSchema);

// Notification Preference schema
export const NotificationPreferenceSchema = z
  .object({
    id: z.string().length(26),
    tenantId: z.string().length(26).nullable().optional(),
    userId: z.string().length(26),
    category: z.string().max(100),
    channels: z.array(z.any()).default([]).optional(),
    enabled: z.boolean().default(true).optional(),
  })
  .merge(AuditFieldsSchema);

// User Preferences schema
export const UserPreferencesSchema = z
  .object({
    id: z.string().length(26),
    tenantId: z.string().length(26).nullable().optional(),
    userId: z.string().length(26),
    theme: z.string().max(50).default("light").optional(),
    language: z.string().max(10).default("en").optional(),
    timezone: z.string().max(50).default("UTC").optional(),
    dateFormat: z.string().max(20).default("YYYY-MM-DD").optional(),
    timeFormat: z.string().max(20).default("HH:mm:ss").optional(),
    defaultTenantId: z.string().length(26).nullable().optional(),
    notifications: z.record(z.any()).default({}).optional(),
  })
  .merge(AuditFieldsSchema);

// Tenant Feature Flag schema
export const TenantFeatureFlagSchema = z
  .object({
    id: z.string().length(26),
    tenantId: z.string().length(26),
    featureKey: z.string().max(100),
    enabled: z.boolean().default(true),
    config: z.record(z.any()).default({}).optional(),
  })
  .merge(AuditFieldsSchema);

// Health response schema
export const HealthComponentSchema = z.object({
  status: z.enum(["UP", "DOWN", "DEGRADED"]),
  details: z.record(z.any()).optional(),
});

export const HealthResponseSchema = z.object({
  status: z.enum(["UP", "DOWN", "DEGRADED"]),
  timestamp: z.string().datetime(),
  version: z.string().optional(),
  environment: z.string().optional(),
  components: z.record(HealthComponentSchema).optional(),
});

// Tracing config schema
export const TracingConfigSchema = z.object({
  enabled: z.boolean(),
  exporter: z.enum(["console", "jaeger", "zipkin", "otlp"]),
  endpoint: z.string().nullable(),
});

// Observability status schema
export const ObservabilityStatusSchema = z.object({
  metrics: z.object({
    enabled: z.boolean(),
    port: z.string(),
    endpoint: z.string(),
  }),
  tracing: z.object({
    enabled: z.boolean(),
    exporter: z.enum(["console", "jaeger", "zipkin", "otlp"]),
    endpoint: z.string().nullable(),
  }),
  health: z.object({
    enabled: z.boolean(),
    endpoints: z.object({
      health: z.string(),
      liveness: z.string(),
      readiness: z.string(),
    }),
  }),
  logging: z.object({
    level: z.string(),
    colors: z.boolean(),
  }),
});

// Create OpenAPI routes with zod validation
export function createOpenAPIRoute(
  method: "get" | "post" | "put" | "delete" | "patch",
  path: string,
  {
    tags,
    summary,
    description,
    request,
    responses,
    security,
  }: {
    tags: string[];
    summary: string;
    description?: string;
    request?: {
      query?: z.AnyZodObject;
      params?: z.AnyZodObject;
      body?: {
        content: {
          "application/json": {
            schema: z.ZodType;
          };
        };
      };
    };
    responses: {
      [statusCode: string]: {
        description: string;
        content?: {
          [contentType: string]: {
            schema: z.ZodType;
          };
        };
      };
    };
    security?: { [key: string]: string[] }[];
  },
) {
  return createRoute({
    method,
    path,
    tags,
    summary,
    description,
    request: request || {},
    responses,
    security,
  });
}

// Create OpenAPI app
export function createOpenAPIApp() {
  return new OpenAPIHono();
}
