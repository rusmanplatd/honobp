import type { Context } from 'hono';
import * as jobService from '../services/job.service';
import { JobStatus } from '../utils/queue';
import { logger } from '../utils/observability';
import { z } from 'zod';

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
          name: queue['queueName'], // Access using indexer to bypass private property check
          stats,
        };
      })
    );
    
    return c.json({ queues: queueData });
  } catch (error) {
    logger.error('Error getting queues', {
      error: error instanceof Error ? error.message : 'Unknown error',
    });
    return c.json({ error: 'Failed to get queues' }, 500);
  }
}

/**
 * Get queue details
 */
export async function getQueueDetails(c: Context) {
  try {
    // Validate parameters
    const validationResult = queueParamSchema.safeParse({
      queueName: c.req.param('queueName')
    });
    
    if (!validationResult.success) {
      return c.json({ 
        error: validationResult.error.errors.map(e => e.message).join(', ')
      }, 400);
    }
    
    const { queueName } = validationResult.data;
    const queue = jobService.getQueue(queueName);
    
    if (!queue) {
      return c.json({ error: 'Queue not found' }, 404);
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
    
    return c.json({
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
    logger.error('Error getting queue details', {
      error: error instanceof Error ? error.message : 'Unknown error',
      queueName: c.req.param('queueName'),
    });
    return c.json({ error: 'Failed to get queue details' }, 500);
  }
}

/**
 * Get jobs by status
 */
export async function getJobsByStatus(c: Context) {
  try {
    // Validate path parameters
    const pathValidationResult = jobStatusParamSchema.safeParse({
      queueName: c.req.param('queueName'),
      status: c.req.param('status')
    });
    
    if (!pathValidationResult.success) {
      return c.json({ 
        error: pathValidationResult.error.errors.map(e => e.message).join(', ')
      }, 400);
    }
    
    // Validate query parameters
    const queryValidationResult = paginationQuerySchema.safeParse({
      page: c.req.query('page') || "1",
      limit: c.req.query('limit') || "10"
    });
    
    if (!queryValidationResult.success) {
      return c.json({ 
        error: queryValidationResult.error.errors.map(e => e.message).join(', ')
      }, 400);
    }
    
    const { queueName, status } = pathValidationResult.data;
    const { page, limit } = queryValidationResult.data;
    const offset = (page - 1) * limit;
    
    const jobs = await jobService.getJobsByStatus(queueName, status, offset, limit);
    const total = await jobService.countJobsByStatus(queueName, status);
    
    return c.json({
      jobs,
      pagination: {
        page,
        limit,
        total,
        pages: Math.ceil(total / limit),
      },
    });
  } catch (error) {
    logger.error('Error getting jobs by status', {
      error: error instanceof Error ? error.message : 'Unknown error',
      queueName: c.req.param('queueName'),
      status: c.req.param('status'),
    });
    return c.json({ error: 'Failed to get jobs' }, 500);
  }
}

/**
 * Get job details
 */
export async function getJobDetails(c: Context) {
  try {
    // Validate parameters
    const validationResult = jobParamSchema.safeParse({
      queueName: c.req.param('queueName'),
      jobId: c.req.param('jobId')
    });
    
    if (!validationResult.success) {
      return c.json({ 
        error: validationResult.error.errors.map(e => e.message).join(', ')
      }, 400);
    }
    
    const { queueName, jobId } = validationResult.data;
    const job = await jobService.getJob(queueName, jobId);
    
    if (!job) {
      return c.json({ error: 'Job not found' }, 404);
    }
    
    return c.json({ job });
  } catch (error) {
    logger.error('Error getting job details', {
      error: error instanceof Error ? error.message : 'Unknown error',
      queueName: c.req.param('queueName'),
      jobId: c.req.param('jobId'),
    });
    return c.json({ error: 'Failed to get job details' }, 500);
  }
}

/**
 * Retry a failed job
 */
export async function retryJob(c: Context) {
  try {
    // Validate parameters
    const validationResult = jobParamSchema.safeParse({
      queueName: c.req.param('queueName'),
      jobId: c.req.param('jobId')
    });
    
    if (!validationResult.success) {
      return c.json({ 
        error: validationResult.error.errors.map(e => e.message).join(', ')
      }, 400);
    }
    
    const { queueName, jobId } = validationResult.data;
    const success = await jobService.retryJob(queueName, jobId);
    
    if (!success) {
      return c.json({ error: 'Failed to retry job. Job may not exist or is not in failed state.' }, 400);
    }
    
    return c.json({ success: true, message: 'Job scheduled for retry' });
  } catch (error) {
    logger.error('Error retrying job', {
      error: error instanceof Error ? error.message : 'Unknown error',
      queueName: c.req.param('queueName'),
      jobId: c.req.param('jobId'),
    });
    return c.json({ error: 'Failed to retry job' }, 500);
  }
}

/**
 * Delete a job
 */
export async function deleteJob(c: Context) {
  try {
    // Validate parameters
    const validationResult = jobParamSchema.safeParse({
      queueName: c.req.param('queueName'),
      jobId: c.req.param('jobId')
    });
    
    if (!validationResult.success) {
      return c.json({ 
        error: validationResult.error.errors.map(e => e.message).join(', ')
      }, 400);
    }
    
    const { queueName, jobId } = validationResult.data;
    const success = await jobService.removeJob(queueName, jobId);
    
    if (!success) {
      return c.json({ error: 'Failed to delete job. Job may not exist.' }, 400);
    }
    
    return c.json({ success: true, message: 'Job deleted successfully' });
  } catch (error) {
    logger.error('Error deleting job', {
      error: error instanceof Error ? error.message : 'Unknown error',
      queueName: c.req.param('queueName'),
      jobId: c.req.param('jobId'),
    });
    return c.json({ error: 'Failed to delete job' }, 500);
  }
}

/**
 * Get jobs for a specific tenant
 */
export async function getTenantJobs(c: Context) {
  try {
    const tenantId = c.req.param('tenantId');
    
    if (!tenantId) {
      return c.json({ error: 'Tenant ID is required' }, 400);
    }
    
    // Get all queues
    const queues = jobService.getAllQueues();
    const tenantJobs = [];
    
    // For each queue, find jobs with matching tenant ID in data
    for (const queue of queues) {
      const queueName = queue['queueName'];
      
      // Check each status
      for (const status of Object.values(JobStatus)) {
        const jobs = await queue.getJobsByStatus(status, 0, 100);
        
        // Filter jobs by tenant ID in job data
        const matchingJobs = jobs.filter(job => 
          job.data && job.data.tenantId && job.data.tenantId.toString() === tenantId
        );
        
        if (matchingJobs.length > 0) {
          tenantJobs.push({
            queueName,
            status,
            jobs: matchingJobs
          });
        }
      }
    }
    
    return c.json({ 
      tenantId,
      jobGroups: tenantJobs 
    });
  } catch (error) {
    logger.error('Error getting tenant jobs', {
      error: error instanceof Error ? error.message : 'Unknown error',
      tenantId: c.req.param('tenantId'),
    });
    return c.json({ error: 'Failed to get tenant jobs' }, 500);
  }
} 