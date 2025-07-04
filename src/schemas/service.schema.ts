import { z } from "zod";

// Validation schemas
export const serviceSchema = z.object({
  name: z.string().min(1).max(100),
  description: z.string().optional(),
  category: z.string().min(1).max(50),
  icon: z.string().optional(),
  color: z.string().optional(),
  status: z.enum(["active", "inactive"]).optional(),
  metadata: z.record(z.unknown()).optional(),
  order: z.number().int().min(0).optional(),
});

// Create service validation schema
export const createServiceSchema = serviceSchema;

// Update service validation schema
export const updateServiceSchema = serviceSchema.partial();

// Service ID parameter schema
export const serviceIdParamSchema = z.object({
  id: z.string().min(1, "Service ID is required"),
});

// Response schemas
export const serviceResponseSchema = z.object({
  success: z.boolean(),
  data: serviceSchema,
});

export const servicesResponseSchema = z.object({
  success: z.boolean(),
  data: z.array(serviceSchema),
});

export const categoriesResponseSchema = z.object({
  success: z.boolean(),
  data: z.array(z.string()),
});

export const errorResponseSchema = z.object({
  success: z.boolean().default(false),
  message: z.string(),
  errors: z.array(z.string()).optional(),
});
