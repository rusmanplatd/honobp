import { z } from 'zod';
import { JobStatus } from '../utils/queue';

// Define validation schemas
export const queueParamSchema = z.object({
  queueName: z.string().min(1, "Queue name is required"),
});

export const jobParamSchema = z.object({
  queueName: z.string().min(1, "Queue name is required"),
  jobId: z.string().min(1, "Job ID is required"),
});

export const jobStatusParamSchema = z.object({
  queueName: z.string().min(1, "Queue name is required"),
  status: z.enum([
    JobStatus.PENDING,
    JobStatus.ACTIVE,
    JobStatus.COMPLETED,
    JobStatus.FAILED,
    JobStatus.DELAYED,
  ], { errorMap: () => ({ message: "Invalid job status" }) }),
});

export const paginationQuerySchema = z.object({
  page: z.string().regex(/^\d+$/).transform(val => parseInt(val, 10)).optional().default("1"),
  limit: z.string().regex(/^\d+$/).transform(val => parseInt(val, 10)).optional().default("10"),
}); 