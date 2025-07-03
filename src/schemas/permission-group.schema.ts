import { z } from 'zod';

// Create permission group schema
export const createPermissionGroupSchema = z.object({
  name: z.string().min(2).max(100),
  description: z.string().optional(),
  permissions: z.array(z.string()).optional(),
});

// Update permission group schema
export const updatePermissionGroupSchema = z.object({
  name: z.string().min(2).max(100).optional(),
  description: z.string().optional().nullable(),
  permissions: z.array(z.string()).optional(),
}); 