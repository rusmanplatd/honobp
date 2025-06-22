import { queueManager, JobPriority, JobStatus, Queue } from '../utils/queue';
import { logger } from '../utils/observability';

/**
 * Job Service - Manages job queues and processing
 */
export class JobService {
  /**
   * Get a queue by name
   */
  getQueue(queueName: string): Queue {
    return queueManager.getQueue(queueName);
  }
  
  /**
   * Create a new job in a specific queue
   */
  async createJob<T = any>(
    queueName: string,
    jobName: string,
    data: T,
    options?: {
      priority?: JobPriority;
      delay?: number;
      maxAttempts?: number;
    }
  ): Promise<string> {
    const queue = queueManager.getQueue(queueName);
    return queue.add(jobName, data, options);
  }

  /**
   * Get a job by ID
   */
  async getJob(queueName: string, jobId: string) {
    const queue = queueManager.getQueue(queueName);
    return queue.getJob(jobId);
  }

  /**
   * Get jobs by status
   */
  async getJobsByStatus(
    queueName: string,
    status: JobStatus,
    offset = 0,
    limit = 10
  ) {
    const queue = queueManager.getQueue(queueName);
    return queue.getJobsByStatus(status, offset, limit);
  }

  /**
   * Count jobs by status
   */
  async countJobsByStatus(queueName: string, status: JobStatus) {
    const queue = queueManager.getQueue(queueName);
    return queue.countJobsByStatus(status);
  }

  /**
   * Retry a failed job
   */
  async retryJob(queueName: string, jobId: string) {
    const queue = queueManager.getQueue(queueName);
    return queue.retryFailedJob(jobId);
  }

  /**
   * Remove a job
   */
  async removeJob(queueName: string, jobId: string) {
    const queue = queueManager.getQueue(queueName);
    return queue.removeJob(jobId);
  }

  /**
   * Get queue stats
   */
  async getQueueStats(queueName: string) {
    const queue = queueManager.getQueue(queueName);
    return queue.getStats();
  }

  /**
   * Get all queues
   */
  getAllQueues() {
    return queueManager.getAllQueues();
  }

  /**
   * Register a job processor
   */
  registerJobProcessor<T = any, R = any>(
    queueName: string,
    jobName: string,
    handler: (data: T) => Promise<R>
  ) {
    const queue = queueManager.getQueue(queueName);
    queue.process(jobName, handler);
    logger.info(`Registered processor for job ${jobName} in queue ${queueName}`);
  }
}

// Create singleton instance
export const jobService = new JobService(); 