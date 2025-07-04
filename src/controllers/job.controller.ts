import type { Context } from "hono";
import * as jobService from "../services/job.service";
import { JobStatus } from "../utils/queue";
import {
  queueParamSchema,
  jobParamSchema,
  jobStatusParamSchema,
  paginationQuerySchema,
} from "../schemas/job.schema";
import {
  successResponse,
  notFoundResponse,
  badRequestResponse,
  handleControllerError,
} from "../utils/responseUtils";
import { validateRequestAndThrow } from "../utils/validator";

/**
 * Get all queues
 */
export async function getQueues(c: Context) {
  try {
    const queues = jobService.getAllQueues();

    const queueData = await Promise.all(
      queues.map(async (queue) => {
        const stats = await queue.getStats();
        return {
          name: queue["queueName"], // Access using indexer to bypass private property check
          stats,
        };
      }),
    );

    return successResponse(c, { queues: queueData });
  } catch (error) {
    return handleControllerError(c, error, "queues");
  }
}

/**
 * Get queue details
 */
export async function getQueueDetails(c: Context) {
  try {
    // Validate parameters
    const { queueName } = await validateRequestAndThrow(c, queueParamSchema);

    const queue = jobService.getQueue(queueName);

    if (!queue) {
      return notFoundResponse(c, "Queue not found");
    }

    const stats = await queue.getStats();

    // Get a sample of jobs by status
    const [pending, active, completed, failed, delayed] = await Promise.all([
      queue.getJobsByStatus(JobStatus.PENDING, 0, 10),
      queue.getJobsByStatus(JobStatus.ACTIVE, 0, 10),
      queue.getJobsByStatus(JobStatus.COMPLETED, 0, 10),
      queue.getJobsByStatus(JobStatus.FAILED, 0, 10),
      queue.getJobsByStatus(JobStatus.DELAYED, 0, 10),
    ]);

    return successResponse(c, {
      name: queueName,
      stats,
      jobs: {
        pending,
        active,
        completed,
        failed,
        delayed,
      },
    });
  } catch (error) {
    return handleControllerError(c, error, "queue details");
  }
}

/**
 * Get jobs by status
 */
export async function getJobsByStatus(c: Context) {
  try {
    // Validate path parameters
    const pathParams = await validateRequestAndThrow(c, jobStatusParamSchema);

    // Validate query parameters
    const queryParams = await validateRequestAndThrow(c, paginationQuerySchema);

    const { queueName, status } = pathParams;
    const { page, limit } = queryParams;
    const offset = (page - 1) * limit;

    const jobs = await jobService.getJobsByStatus(
      queueName,
      status,
      offset,
      limit,
    );
    const total = await jobService.countJobsByStatus(queueName, status);

    return successResponse(c, {
      jobs,
      pagination: {
        page,
        limit,
        total,
        pages: Math.ceil(total / limit),
      },
    });
  } catch (error) {
    return handleControllerError(c, error, "jobs by status");
  }
}

/**
 * Get job details
 */
export async function getJobDetails(c: Context) {
  try {
    // Validate parameters
    const { queueName, jobId } = await validateRequestAndThrow(
      c,
      jobParamSchema,
    );

    const job = await jobService.getJob(queueName, jobId);

    if (!job) {
      return notFoundResponse(c, "Job not found");
    }

    return successResponse(c, { job });
  } catch (error) {
    return handleControllerError(c, error, "job details");
  }
}

/**
 * Retry a failed job
 */
export async function retryJob(c: Context) {
  try {
    // Validate parameters
    const { queueName, jobId } = await validateRequestAndThrow(
      c,
      jobParamSchema,
    );

    const jobSuccess = await jobService.retryJob(queueName, jobId);

    if (!jobSuccess) {
      return badRequestResponse(
        c,
        "Failed to retry job. Job may not exist or is not in failed state.",
      );
    }

    return successResponse(c, { message: "Job scheduled for retry" });
  } catch (error) {
    return handleControllerError(c, error, "job retry");
  }
}

/**
 * Delete a job
 */
export async function deleteJob(c: Context) {
  try {
    // Validate parameters
    const { queueName, jobId } = await validateRequestAndThrow(
      c,
      jobParamSchema,
    );

    const jobSuccess = await jobService.removeJob(queueName, jobId);

    if (!jobSuccess) {
      return badRequestResponse(c, "Failed to delete job. Job may not exist.");
    }

    return successResponse(c, { message: "Job deleted successfully" });
  } catch (error) {
    return handleControllerError(c, error, "job deletion");
  }
}

/**
 * Get jobs for a specific tenant
 */
export async function getTenantJobs(c: Context) {
  try {
    const tenantId = c.req.param("tenantId");

    if (!tenantId) {
      return badRequestResponse(c, "Tenant ID is required");
    }

    // Get all queues
    const queues = jobService.getAllQueues();
    const tenantJobs = [];

    // For each queue, find jobs with matching tenant ID in data
    for (const queue of queues) {
      const queueName = queue["queueName"];

      // Check each status
      for (const status of Object.values(JobStatus)) {
        const jobs = await queue.getJobsByStatus(status, 0, 100);

        // Filter jobs by tenant ID in job data
        const matchingJobs = jobs.filter(
          (job) =>
            job.data &&
            job.data.tenantId &&
            job.data.tenantId.toString() === tenantId,
        );

        if (matchingJobs.length > 0) {
          tenantJobs.push({
            queueName,
            status,
            jobs: matchingJobs,
          });
        }
      }
    }

    return successResponse(c, {
      tenantId,
      jobGroups: tenantJobs,
    });
  } catch (error) {
    return handleControllerError(c, error, "tenant jobs");
  }
}
