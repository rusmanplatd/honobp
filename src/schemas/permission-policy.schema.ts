import { z } from 'zod';

// Define schemas for validation and OpenAPI
export const policyRuleSchema = z.object({
  resource: z.string(),
  action: z.string(),
  effect: z.enum(['allow', 'deny']),
  condition: z.record(z.any()).optional(),
});

export const createPolicySchema = z.object({
  name: z.string().min(3).max(100),
  tenantId: z.string().length(26).optional(),
  description: z.string().optional(),
  priority: z.number().optional(),
  rules: z.array(policyRuleSchema).min(1),
});

export const updatePolicySchema = z.object({
  name: z.string().min(3).max(100).optional(),
  description: z.string().optional(),
  active: z.boolean().optional(),
  priority: z.number().optional(),
  rules: z.array(policyRuleSchema).optional(),
});

export const policySchema = z.object({
  id: z.string().length(26),
  tenantId: z.string().length(26).nullable(),
  name: z.string(),
  description: z.string().nullable(),
  active: z.boolean(),
  priority: z.number(),
  rules: z.array(policyRuleSchema),
  createdAt: z.string().datetime(),
  updatedAt: z.string().datetime(),
});

export const policyResponseSchema = z.object({
  success: z.boolean(),
  data: policySchema,
});

export const policiesResponseSchema = z.object({
  success: z.boolean(),
  data: z.array(policySchema),
});

export const rolePolicyAssignmentSchema = z.object({
  roleId: z.string().length(26),
  policyId: z.string().length(26),
}); 