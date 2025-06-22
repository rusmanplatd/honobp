import type { Context } from 'hono';
import { jobService } from '../services/job.service';
import { JobStatus } from '../utils/queue';
import { logger } from '../utils/observability';

/**
 * Job Controller - Handles job and queue management API endpoints
 */
export class JobController {
  /**
   * Get all queues
   */
  async getQueues(c: Context) {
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
  async getQueueDetails(c: Context) {
    try {
      const queueName = c.req.param('queueName');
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
  async getJobsByStatus(c: Context) {
    try {
      const queueName = c.req.param('queueName');
      const status = c.req.param('status') as JobStatus;
      const page = parseInt(c.req.query('page') || '1', 10);
      const limit = parseInt(c.req.query('limit') || '10', 10);
      const offset = (page - 1) * limit;
      
      // Validate status
      if (!Object.values(JobStatus).includes(status)) {
        return c.json({ error: 'Invalid status' }, 400);
      }
      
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
  async getJobDetails(c: Context) {
    try {
      const queueName = c.req.param('queueName');
      const jobId = c.req.param('jobId');
      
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
  async retryJob(c: Context) {
    try {
      const queueName = c.req.param('queueName');
      const jobId = c.req.param('jobId');
      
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
  async deleteJob(c: Context) {
    try {
      const queueName = c.req.param('queueName');
      const jobId = c.req.param('jobId');
      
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
}

// Create singleton instance
export const jobController = new JobController(); 