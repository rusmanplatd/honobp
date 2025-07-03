import { z } from 'zod';

// Define recursive condition schema with proper OpenAPI support
export const conditionSchema = z.object({
  type: z.string().openapi({ description: 'Type of condition (e.g., "field", "and", "or")' }),
  field: z.string().optional().openapi({ description: 'Field name for field-based conditions' }),
  operator: z.string().optional().openapi({ description: 'Operator for field-based conditions (e.g., "equals", "contains")' }),
  value: z.union([z.string(), z.number(), z.boolean(), z.null()]).optional().openapi({ description: 'Value to compare against' }),
  conditions: z.array(z.record(z.unknown())).optional().openapi({ description: 'Nested conditions for logical operators' }),
}).openapi({ description: 'Condition definition for permission evaluation' });

export const createConditionalPermissionSchema = z.object({
  roleId: z.string().length(26).openapi({ description: 'ULID of the role' }),
  permissionName: z.string().openapi({ description: 'Name of the permission' }),
  condition: conditionSchema,
  description: z.string().optional().openapi({ description: 'Optional description of the conditional permission' }),
}).openapi({ description: 'Schema for creating a conditional permission' });

export const updateConditionalPermissionSchema = z.object({
  condition: conditionSchema.optional(),
  description: z.string().optional().openapi({ description: 'Optional description of the conditional permission' }),
}).openapi({ description: 'Schema for updating a conditional permission' });

export const conditionalPermissionSchema = z.object({
  id: z.string().length(26).openapi({ description: 'ULID of the conditional permission' }),
  roleId: z.string().length(26).openapi({ description: 'ULID of the role' }),
  permissionId: z.string().length(26).openapi({ description: 'ULID of the permission' }),
  condition: conditionSchema,
  description: z.string().nullable().openapi({ description: 'Description of the conditional permission' }),
  createdAt: z.string().datetime().openapi({ description: 'Creation timestamp' }),
  updatedAt: z.string().datetime().openapi({ description: 'Last update timestamp' }),
}).openapi({ description: 'Conditional permission object' });

export const conditionalPermissionResponseSchema = z.object({
  success: z.boolean().openapi({ description: 'Indicates if the request was successful' }),
  data: conditionalPermissionSchema,
}).openapi({ description: 'Response containing a single conditional permission' });

export const conditionalPermissionsResponseSchema = z.object({
  success: z.boolean().openapi({ description: 'Indicates if the request was successful' }),
  data: z.array(conditionalPermissionSchema).openapi({ description: 'Array of conditional permissions' }),
}).openapi({ description: 'Response containing multiple conditional permissions' }); 