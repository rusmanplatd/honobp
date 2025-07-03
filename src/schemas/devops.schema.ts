import { z } from 'zod';

// Schema definitions for OpenAPI documentation
export const doraMetricsSchema = z.object({
  deploymentFrequency: z.number(),
  leadTimeForChanges: z.number(),
  changeFailureRate: z.number(),
  timeToRestore: z.number(),
  period: z.string(),
});

export const pipelineSchema = z.object({
  id: z.string(),
  name: z.string(),
  status: z.enum(['pending', 'running', 'success', 'failed']),
  createdAt: z.string().datetime(),
  updatedAt: z.string().datetime(),
});

export const pipelineMetricsSchema = z.object({
  totalRuns: z.number().int(),
  successRate: z.number(),
  averageDuration: z.number(),
  lastRunStatus: z.string(),
});

export const infrastructureTemplateSchema = z.object({
  name: z.string().min(1).max(100),
  description: z.string().optional(),
  template: z.string(),
  variables: z.record(z.any()).optional(),
});

export const stackSchema = z.object({
  id: z.string(),
  name: z.string(),
  status: z.enum(['creating', 'active', 'updating', 'deleting', 'failed']),
  resources: z.array(z.any()),
  createdAt: z.string().datetime(),
  updatedAt: z.string().datetime(),
});

export const deploymentSchema = z.object({
  id: z.string(),
  status: z.enum(['pending', 'deploying', 'success', 'failed', 'rolled-back']),
  environment: z.string(),
  version: z.string(),
  createdAt: z.string().datetime(),
  updatedAt: z.string().datetime(),
});

export const errorResponseSchema = z.object({
  success: z.boolean().default(false),
  message: z.string(),
  error: z.object({
    type: z.string(),
    code: z.string().optional(),
    details: z.record(z.any()).optional(),
  }).optional(),
}); 