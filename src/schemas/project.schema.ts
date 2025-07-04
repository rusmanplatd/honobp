import { z } from "zod";

// Validation schemas
export const projectSchema = z.object({
  name: z.string().min(1).max(100),
  description: z.string().optional(),
  imageUrl: z.string().url().optional(),
  imageAlt: z.string().optional(),
  status: z.enum(["active", "inactive", "completed", "on-hold"]).optional(),
  priority: z.number().int().min(0).optional(),
  startDate: z.string().datetime().optional(),
  endDate: z.string().datetime().optional(),
  tags: z.array(z.string()).optional(),
  metadata: z.record(z.unknown()).optional(),
  serviceIds: z.array(z.string()).optional(),
});

export const updateProjectSchema = projectSchema.partial();

// Additional schemas from routes
export const createProjectSchema = z.object({
  name: z.string().min(1).max(100),
  description: z.string().optional(),
  imageUrl: z.string().url().optional(),
  imageAlt: z.string().optional(),
  status: z.enum(["active", "inactive", "completed", "on-hold"]).optional(),
  priority: z.number().int().min(0).optional(),
  startDate: z.string().datetime().optional(),
  endDate: z.string().datetime().optional(),
  tags: z.array(z.string()).optional(),
  metadata: z.record(z.unknown()).optional(),
  serviceIds: z.array(z.string()).optional(),
});

export const projectIdParamSchema = z.object({
  id: z.string().min(1, "Project ID is required"),
});

export const projectResponseSchema = z.object({
  success: z.boolean(),
  data: projectSchema,
});

export const projectsResponseSchema = z.object({
  success: z.boolean(),
  data: z.array(projectSchema),
});

export const featureStatusResponseSchema = z.object({
  success: z.boolean(),
  data: z.object({
    enabled: z.boolean(),
  }),
});

export const serviceSchema = z.object({
  id: z.string().length(26),
  tenantId: z.string().length(26).nullable(),
  name: z.string().max(100),
  description: z.string().nullable(),
  category: z.string().max(50),
  icon: z.string().max(100).nullable(),
  color: z.string().max(20).nullable(),
  status: z.string().max(50).default("active"),
  metadata: z.record(z.any()).nullable(),
  order: z.number().int().nullable(),
  createdAt: z.string().datetime(),
  updatedAt: z.string().datetime(),
  createdBy: z.string().length(26).nullable(),
  updatedBy: z.string().length(26).nullable(),
});

export const servicesResponseSchema = z.object({
  success: z.boolean(),
  data: z.array(serviceSchema),
});

export const errorResponseSchema = z.object({
  success: z.boolean().default(false),
  message: z.string(),
  errors: z.array(z.string()).optional(),
});
