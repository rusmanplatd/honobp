import { z } from "zod";
import { JobStatus } from "../utils/queue";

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
  status: z.enum(
    [
      JobStatus.PENDING,
      JobStatus.ACTIVE,
      JobStatus.COMPLETED,
      JobStatus.FAILED,
      JobStatus.DELAYED,
    ],
    { errorMap: () => ({ message: "Invalid job status" }) },
  ),
});

export const paginationQuerySchema = z.object({
  page: z
    .string()
    .regex(/^\d+$/)
    .transform((val) => parseInt(val, 10))
    .optional()
    .default("1"),
  limit: z
    .string()
    .regex(/^\d+$/)
    .transform((val) => parseInt(val, 10))
    .optional()
    .default("10"),
});

// Response schemas for OpenAPI documentation
export const jobSchema = z.object({
  id: z.string(),
  name: z.string(),
  data: z.any(),
  status: z.enum([
    JobStatus.PENDING,
    JobStatus.ACTIVE,
    JobStatus.COMPLETED,
    JobStatus.FAILED,
    JobStatus.DELAYED,
  ]),
  progress: z.number().optional(),
  createdAt: z.string().datetime(),
  processedAt: z.string().datetime().optional(),
  completedAt: z.string().datetime().optional(),
  failedAt: z.string().datetime().optional(),
  error: z.string().optional(),
});

export const queueStatsSchema = z.object({
  pending: z.number(),
  active: z.number(),
  completed: z.number(),
  failed: z.number(),
  delayed: z.number(),
});

export const queueSchema = z.object({
  name: z.string(),
  stats: queueStatsSchema,
});

export const queuesResponseSchema = z.object({
  success: z.boolean(),
  data: z.object({
    queues: z.array(queueSchema),
  }),
});

export const queueDetailsResponseSchema = z.object({
  success: z.boolean(),
  data: z.object({
    name: z.string(),
    stats: queueStatsSchema,
    jobs: z.object({
      pending: z.array(jobSchema),
      active: z.array(jobSchema),
      completed: z.array(jobSchema),
      failed: z.array(jobSchema),
      delayed: z.array(jobSchema),
    }),
  }),
});

export const jobsResponseSchema = z.object({
  success: z.boolean(),
  data: z.object({
    jobs: z.array(jobSchema),
    pagination: z.object({
      page: z.number(),
      limit: z.number(),
      total: z.number(),
      pages: z.number(),
    }),
  }),
});

export const jobDetailsResponseSchema = z.object({
  success: z.boolean(),
  data: z.object({
    job: jobSchema,
  }),
});

export const tenantJobsResponseSchema = z.object({
  success: z.boolean(),
  data: z.object({
    tenantId: z.string(),
    jobGroups: z.array(
      z.object({
        queueName: z.string(),
        status: z.enum([
          JobStatus.PENDING,
          JobStatus.ACTIVE,
          JobStatus.COMPLETED,
          JobStatus.FAILED,
          JobStatus.DELAYED,
        ]),
        jobs: z.array(jobSchema),
      }),
    ),
  }),
});

export const createJobSchema = z.object({
  name: z.string().min(1, "Job name is required"),
  data: z.any().optional(),
  priority: z.number().optional(),
  delay: z.number().optional(),
  repeat: z
    .object({
      pattern: z.string(),
      limit: z.number().optional(),
      endDate: z.string().datetime().optional(),
    })
    .optional(),
});

export const createJobResponseSchema = z.object({
  success: z.boolean(),
  data: z.object({
    job: jobSchema,
  }),
});

export const successResponseSchema = z.object({
  success: z.boolean(),
  message: z.string(),
});

export const errorResponseSchema = z.object({
  success: z.boolean(),
  message: z.string(),
  error: z.string().optional(),
});
