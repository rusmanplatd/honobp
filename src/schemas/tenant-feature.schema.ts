import { z } from "zod";

// Validation schemas
export const featureFlagSchema = z.object({
  enabled: z.boolean(),
  config: z.record(z.any()).optional(),
});

export const bulkFeatureFlagsSchema = z.record(
  z.union([
    z.boolean(),
    z.object({
      enabled: z.boolean(),
      config: z.record(z.any()).optional(),
    }),
  ]),
);

// Response schemas
export const tenantFeatureFlagSchema = z.object({
  Id: z.string(),
  tenantId: z.string(),
  featureKey: z.string(),
  enabled: z.boolean(),
  config: z.record(z.any()),
  createdAt: z.string().datetime().nullable(),
  updatedAt: z.string().datetime().nullable(),
});

export const tenantFeatureFlagsResponseSchema = z.object({
  success: z.boolean(),
  data: z.array(tenantFeatureFlagSchema),
});

export const tenantFeatureFlagResponseSchema = z.object({
  success: z.boolean(),
  data: tenantFeatureFlagSchema,
});

export const errorResponseSchema = z.object({
  success: z.boolean(),
  message: z.string(),
});
