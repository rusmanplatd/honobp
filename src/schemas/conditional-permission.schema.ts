import { z } from 'zod';

// Define recursive condition schema
type ConditionType = {
  type: string;
  field?: string;
  operator?: string;
  value?: any;
  conditions?: ConditionType[];
};

export const conditionSchema: z.ZodType<ConditionType> = z.lazy(() =>
  z.object({
    type: z.string(),
    field: z.string().optional(),
    operator: z.string().optional(),
    value: z.any().optional(),
    conditions: z.array(conditionSchema).optional(),
  })
);

export const createConditionalPermissionSchema = z.object({
  roleId: z.string().length(26),
  permissionName: z.string(),
  condition: conditionSchema,
  description: z.string().optional(),
});

export const updateConditionalPermissionSchema = z.object({
  condition: conditionSchema.optional(),
  description: z.string().optional(),
});

export const conditionalPermissionSchema = z.object({
  id: z.string().length(26),
  roleId: z.string().length(26),
  permissionId: z.string().length(26),
  condition: conditionSchema,
  description: z.string().nullable(),
  createdAt: z.string().datetime(),
  updatedAt: z.string().datetime(),
});

export const conditionalPermissionResponseSchema = z.object({
  success: z.boolean(),
  data: conditionalPermissionSchema,
});

export const conditionalPermissionsResponseSchema = z.object({
  success: z.boolean(),
  data: z.array(conditionalPermissionSchema),
}); 