import { nanoid } from 'nanoid';
import { logger } from './observability';

export enum JobStatus {
  PENDING = 'pending',
  ACTIVE = 'active',
  COMPLETED = 'completed',
  FAILED = 'failed',
  DELAYED = 'delayed',
  RETRYING = 'retrying',
}

export enum JobPriority {
  LOW = 1,
  NORMAL = 2,
  HIGH = 3,
  CRITICAL = 4,
}

export interface JobData {
  id: string;
  queue: string;
  name: string;
  data: any;
  status: JobStatus;
  priority: JobPriority;
  attempts: number;
  maxAttempts: number;
  delay: number; // milliseconds
  createdAt: number;
  updatedAt: number;
  startedAt?: number;
  completedAt?: number;
  failedAt?: number;
  error?: string;
  result?: any;
}

export interface JobOptions {
  priority?: JobPriority;
  delay?: number; // milliseconds
  maxAttempts?: number;
}

export class Queue {
  public readonly queueName: string;
  private redisClient: any;
  private processingJobs: Map<string, boolean> = new Map();
  private handlers: Map<string, (data: any) => Promise<any>> = new Map();
  private isProcessing = false;
  private pollInterval = 1000; // 1 second
  private processingTimeout = 30000; // 30 seconds
  private pollTimer: NodeJS.Timeout | null = null;

  constructor(queueName: string) {
    this.queueName = queueName;
    // @ts-ignore - Global type definition issue
    this.redisClient = global.redisClient;
    
    if (!this.redisClient) {
      logger.warn(`Redis client not available for queue: ${queueName}. Queue will not be persistent.`);
    }
  }

  /**
   * Add a job to the queue
   */
  async add<T = any>(
    jobName: string,
    data: T,
    options: JobOptions = {}
  ): Promise<string> {
    const jobId = nanoid();
    const now = Date.now();
    
    const job: JobData = {
      id: jobId,
      queue: this.queueName,
      name: jobName,
      data,
      status: options.delay && options.delay > 0 ? JobStatus.DELAYED : JobStatus.PENDING,
      priority: options.priority || JobPriority.NORMAL,
      attempts: 0,
      maxAttempts: options.maxAttempts || 3,
      delay: options.delay || 0,
      createdAt: now,
      updatedAt: now,
    };

    if (this.redisClient) {
      // Store job in Redis
      const jobKey = `queue:${this.queueName}:job:${jobId}`;
      await this.redisClient.hSet(jobKey, {
        ...job,
        data: JSON.stringify(data),
      });

      // Add to the appropriate list
      if (job.status === JobStatus.DELAYED) {
        const processAt = now + job.delay;
        await this.redisClient.zAdd(`queue:${this.queueName}:delayed`, {
          score: processAt,
          value: jobId,
        });
      } else {
        // Add to pending list with priority
        await this.redisClient.zAdd(`queue:${this.queueName}:pending`, {
          score: job.priority,
          value: jobId,
        });
      }

      logger.debug(`Added job ${jobId} to queue ${this.queueName}`);
    } else {
      // In-memory fallback
      logger.debug(`Added job ${jobId} to in-memory queue ${this.queueName}`);
    }

    return jobId;
  }

  /**
   * Register a job handler
   */
  process<T = any, R = any>(
    jobName: string,
    handler: (data: T) => Promise<R>
  ): void {
    this.handlers.set(jobName, handler as (data: any) => Promise<any>);
    logger.info(`Registered handler for job type: ${jobName} in queue: ${this.queueName}`);
  }

  /**
   * Start processing jobs
   */
  async start(): Promise<void> {
    if (this.isProcessing) {
      logger.warn(`Queue ${this.queueName} is already processing`);
      return;
    }

    this.isProcessing = true;
    logger.info(`Started processing queue: ${this.queueName}`);

    // Start the polling
    this.poll();
  }

  /**
   * Stop processing jobs
   */
  async stop(): Promise<void> {
    if (!this.isProcessing) {
      logger.warn(`Queue ${this.queueName} is not processing`);
      return;
    }

    this.isProcessing = false;
    
    if (this.pollTimer) {
      clearTimeout(this.pollTimer);
      this.pollTimer = null;
    }
    
    logger.info(`Stopped processing queue: ${this.queueName}`);
  }

  /**
   * Poll for jobs
   */
  private poll = async (): Promise<void> => {
    if (!this.isProcessing) return;

    try {
      // First, move any ready delayed jobs to the pending queue
      await this.moveDelayedToPending();
      
      // Then process pending jobs
      await this.processPendingJobs();
    } catch (error) {
      logger.error(`Error polling queue ${this.queueName}`, {
        error: error instanceof Error ? error.message : 'Unknown error',
        stack: error instanceof Error ? error.stack : undefined,
      });
    } finally {
      // Schedule next poll
      this.pollTimer = setTimeout(this.poll, this.pollInterval);
    }
  };

  /**
   * Move delayed jobs that are ready to the pending queue
   */
  private async moveDelayedToPending(): Promise<void> {
    if (!this.redisClient) return;

    const now = Date.now();
    
    // Get all delayed jobs that are ready to be processed
    const jobs = await this.redisClient.zRangeByScore(
      `queue:${this.queueName}:delayed`,
      0,
      now
    );

    if (jobs && jobs.length > 0) {
      const pipeline = this.redisClient.pipeline();
      
      for (const jobId of jobs) {
        // Get job data
        const jobKey = `queue:${this.queueName}:job:${jobId}`;
        const job = await this.redisClient.hGetAll(jobKey);
        
        if (job) {
          // Update status
          job.status = JobStatus.PENDING;
          job.updatedAt = now;
          
          pipeline.hSet(jobKey, {
            status: JobStatus.PENDING,
            updatedAt: now,
          });
          
          // Move from delayed to pending
          pipeline.zRem(`queue:${this.queueName}:delayed`, jobId);
          pipeline.zAdd(`queue:${this.queueName}:pending`, {
            score: job.priority || JobPriority.NORMAL,
            value: jobId,
          });
        }
      }
      
      await pipeline.exec();
      logger.debug(`Moved ${jobs.length} delayed jobs to pending in queue ${this.queueName}`);
    }
  }

  /**
   * Process pending jobs
   */
  private async processPendingJobs(): Promise<void> {
    if (!this.redisClient) return;

    // Get highest priority jobs (lowest score first)
    const jobs = await this.redisClient.zRange(
      `queue:${this.queueName}:pending`,
      0,
      9,
      { REV: true }
    );

    if (!jobs || jobs.length === 0) return;

    for (const jobId of jobs) {
      // Skip if already processing
      if (this.processingJobs.has(jobId)) continue;

      // Mark as processing
      this.processingJobs.set(jobId, true);

      // Process in background
      this.processJob(jobId).finally(() => {
        this.processingJobs.delete(jobId);
      });
    }
  }

  /**
   * Process a single job
   */
  private async processJob(jobId: string): Promise<void> {
    if (!this.redisClient) return;

    const jobKey = `queue:${this.queueName}:job:${jobId}`;
    const jobData = await this.redisClient.hGetAll(jobKey);

    if (!jobData) {
      logger.warn(`Job ${jobId} not found in queue ${this.queueName}`);
      await this.redisClient.zRem(`queue:${this.queueName}:pending`, jobId);
      return;
    }

    // Parse job data
    const job: JobData = {
      ...jobData,
      data: JSON.parse(jobData.data || '{}'),
      attempts: parseInt(jobData.attempts || '0', 10),
      maxAttempts: parseInt(jobData.maxAttempts || '3', 10),
      priority: parseInt(jobData.priority || '2', 10),
      delay: parseInt(jobData.delay || '0', 10),
      createdAt: parseInt(jobData.createdAt || '0', 10),
      updatedAt: parseInt(jobData.updatedAt || '0', 10),
    };

    // Check if we have a handler for this job type
    const handler = this.handlers.get(job.name);
    if (!handler) {
      logger.warn(`No handler registered for job type: ${job.name} in queue: ${this.queueName}`);
      
      // Move to failed
      await this.markJobAsFailed(
        jobId, 
        job, 
        new Error(`No handler registered for job type: ${job.name}`)
      );
      return;
    }

    // Update job status to active
    const now = Date.now();
    await this.redisClient.hSet(jobKey, {
      status: JobStatus.ACTIVE,
      attempts: job.attempts + 1,
      startedAt: now,
      updatedAt: now,
    });
    
    // Remove from pending list
    await this.redisClient.zRem(`queue:${this.queueName}:pending`, jobId);
    
    // Add to active list
    await this.redisClient.zAdd(`queue:${this.queueName}:active`, {
      score: now,
      value: jobId,
    });

    // Set up timeout for long-running jobs
    const timeout = setTimeout(() => {
      logger.warn(`Job ${jobId} (${job.name}) timed out after ${this.processingTimeout}ms`);
    }, this.processingTimeout);

    try {
      // Execute the handler
      logger.debug(`Processing job ${jobId} (${job.name}) in queue ${this.queueName}`);
      const result = await handler(job.data);
      
      // Job completed successfully
      await this.markJobAsCompleted(jobId, job, result);
    } catch (error) {
      // Job failed
      logger.error(`Error processing job ${jobId} (${job.name})`, {
        error: error instanceof Error ? error.message : 'Unknown error',
        stack: error instanceof Error ? error.stack : undefined,
      });
      
      // Check if we should retry
      if (job.attempts < job.maxAttempts - 1) {
        await this.retryJob(jobId, job, error as Error);
      } else {
        await this.markJobAsFailed(jobId, job, error as Error);
      }
    } finally {
      clearTimeout(timeout);
    }
  }

  /**
   * Mark a job as completed
   */
  private async markJobAsCompleted(
    jobId: string,
    job: JobData,
    result: any
  ): Promise<void> {
    if (!this.redisClient) return;

    const now = Date.now();
    const jobKey = `queue:${this.queueName}:job:${jobId}`;
    
    // Update job
    await this.redisClient.hSet(jobKey, {
      status: JobStatus.COMPLETED,
      completedAt: now,
      updatedAt: now,
      result: JSON.stringify(result),
    });
    
    // Remove from active list
    await this.redisClient.zRem(`queue:${this.queueName}:active`, jobId);
    
    // Add to completed list
    await this.redisClient.zAdd(`queue:${this.queueName}:completed`, {
      score: now,
      value: jobId,
    });
    
    // Set expiry for completed job (24 hours)
    await this.redisClient.expire(jobKey, 86400);
    
    logger.debug(`Job ${jobId} (${job.name}) completed successfully`);
  }

  /**
   * Mark a job as failed
   */
  private async markJobAsFailed(
    jobId: string,
    job: JobData,
    error: Error
  ): Promise<void> {
    if (!this.redisClient) return;

    const now = Date.now();
    const jobKey = `queue:${this.queueName}:job:${jobId}`;
    
    // Update job
    await this.redisClient.hSet(jobKey, {
      status: JobStatus.FAILED,
      failedAt: now,
      updatedAt: now,
      error: error.message,
    });
    
    // Remove from active list
    await this.redisClient.zRem(`queue:${this.queueName}:active`, jobId);
    
    // Add to failed list
    await this.redisClient.zAdd(`queue:${this.queueName}:failed`, {
      score: now,
      value: jobId,
    });
    
    logger.error(`Job ${jobId} (${job.name}) failed after ${job.attempts} attempts: ${error.message}`);
  }

  /**
   * Retry a job
   */
  private async retryJob(
    jobId: string,
    job: JobData,
    error: Error
  ): Promise<void> {
    if (!this.redisClient) return;

    const now = Date.now();
    const jobKey = `queue:${this.queueName}:job:${jobId}`;
    
    // Calculate backoff delay (exponential)
    const backoff = Math.pow(2, job.attempts) * 1000; // 2^attempts seconds
    const nextAttemptAt = now + backoff;
    
    // Update job
    await this.redisClient.hSet(jobKey, {
      status: JobStatus.RETRYING,
      updatedAt: now,
      error: error.message,
    });
    
    // Remove from active list
    await this.redisClient.zRem(`queue:${this.queueName}:active`, jobId);
    
    // Add to delayed list with backoff
    await this.redisClient.zAdd(`queue:${this.queueName}:delayed`, {
      score: nextAttemptAt,
      value: jobId,
    });
    
    logger.warn(`Job ${jobId} (${job.name}) failed, will retry in ${backoff}ms: ${error.message}`);
  }

  /**
   * Get job by ID
   */
  async getJob(jobId: string): Promise<JobData | null> {
    if (!this.redisClient) return null;

    const jobKey = `queue:${this.queueName}:job:${jobId}`;
    const jobData = await this.redisClient.hGetAll(jobKey);
    
    if (!jobData || Object.keys(jobData).length === 0) {
      return null;
    }
    
    return {
      ...jobData,
      data: JSON.parse(jobData.data || '{}'),
      attempts: parseInt(jobData.attempts || '0', 10),
      maxAttempts: parseInt(jobData.maxAttempts || '3', 10),
      priority: parseInt(jobData.priority || '2', 10),
      delay: parseInt(jobData.delay || '0', 10),
      createdAt: parseInt(jobData.createdAt || '0', 10),
      updatedAt: parseInt(jobData.updatedAt || '0', 10),
      startedAt: jobData.startedAt ? parseInt(jobData.startedAt, 10) : undefined,
      completedAt: jobData.completedAt ? parseInt(jobData.completedAt, 10) : undefined,
      failedAt: jobData.failedAt ? parseInt(jobData.failedAt, 10) : undefined,
      result: jobData.result ? JSON.parse(jobData.result) : undefined,
    };
  }

  /**
   * Get jobs by status
   */
  async getJobsByStatus(
    status: JobStatus,
    offset = 0,
    limit = 10
  ): Promise<JobData[]> {
    if (!this.redisClient) return [];

    const listKey = `queue:${this.queueName}:${status}`;
    const jobIds = await this.redisClient.zRange(listKey, offset, offset + limit - 1);
    
    if (!jobIds || jobIds.length === 0) {
      return [];
    }
    
    const jobs: JobData[] = [];
    
    for (const jobId of jobIds) {
      const job = await this.getJob(jobId);
      if (job) {
        jobs.push(job);
      }
    }
    
    return jobs;
  }

  /**
   * Count jobs by status
   */
  async countJobsByStatus(status: JobStatus): Promise<number> {
    if (!this.redisClient) return 0;

    const listKey = `queue:${this.queueName}:${status}`;
    return await this.redisClient.zCard(listKey);
  }

  /**
   * Retry a failed job
   */
  async retryFailedJob(jobId: string): Promise<boolean> {
    if (!this.redisClient) return false;

    const job = await this.getJob(jobId);
    
    if (!job || job.status !== JobStatus.FAILED) {
      return false;
    }
    
    const now = Date.now();
    const jobKey = `queue:${this.queueName}:job:${jobId}`;
    
    // Reset attempts and status
    await this.redisClient.hSet(jobKey, {
      status: JobStatus.PENDING,
      attempts: 0,
      updatedAt: now,
    });
    
    // Remove from failed list
    await this.redisClient.zRem(`queue:${this.queueName}:failed`, jobId);
    
    // Add to pending list
    await this.redisClient.zAdd(`queue:${this.queueName}:pending`, {
      score: job.priority,
      value: jobId,
    });
    
    logger.info(`Retrying failed job ${jobId} (${job.name})`);
    return true;
  }

  /**
   * Remove a job
   */
  async removeJob(jobId: string): Promise<boolean> {
    if (!this.redisClient) return false;

    const job = await this.getJob(jobId);
    
    if (!job) {
      return false;
    }
    
    const jobKey = `queue:${this.queueName}:job:${jobId}`;
    
    // Remove from all lists
    await this.redisClient.zRem(`queue:${this.queueName}:pending`, jobId);
    await this.redisClient.zRem(`queue:${this.queueName}:active`, jobId);
    await this.redisClient.zRem(`queue:${this.queueName}:completed`, jobId);
    await this.redisClient.zRem(`queue:${this.queueName}:failed`, jobId);
    await this.redisClient.zRem(`queue:${this.queueName}:delayed`, jobId);
    
    // Delete job data
    await this.redisClient.del(jobKey);
    
    logger.info(`Removed job ${jobId} (${job.name})`);
    return true;
  }

  /**
   * Get queue stats
   */
  async getStats(): Promise<{
    pending: number;
    active: number;
    completed: number;
    failed: number;
    delayed: number;
    total: number;
  }> {
    if (!this.redisClient) {
      return {
        pending: 0,
        active: 0,
        completed: 0,
        failed: 0,
        delayed: 0,
        total: 0,
      };
    }

    const [pending, active, completed, failed, delayed] = await Promise.all([
      this.redisClient.zCard(`queue:${this.queueName}:pending`),
      this.redisClient.zCard(`queue:${this.queueName}:active`),
      this.redisClient.zCard(`queue:${this.queueName}:completed`),
      this.redisClient.zCard(`queue:${this.queueName}:failed`),
      this.redisClient.zCard(`queue:${this.queueName}:delayed`),
    ]);
    
    const total = pending + active + completed + failed + delayed;
    
    return {
      pending,
      active,
      completed,
      failed,
      delayed,
      total,
    };
  }
}

// Queue manager to store and retrieve queues
class QueueManager {
  private queues: Map<string, Queue> = new Map();

  /**
   * Get or create a queue
   */
  getQueue(name: string): Queue {
    if (!this.queues.has(name)) {
      this.queues.set(name, new Queue(name));
    }
    return this.queues.get(name)!;
  }

  /**
   * Get all queues
   */
  getAllQueues(): Queue[] {
    return Array.from(this.queues.values());
  }

  /**
   * Start all queues
   */
  async startAll(): Promise<void> {
    for (const queue of this.queues.values()) {
      await queue.start();
    }
  }

  /**
   * Stop all queues
   */
  async stopAll(): Promise<void> {
    for (const queue of this.queues.values()) {
      await queue.stop();
    }
  }
}

// Create singleton instance
export const queueManager = new QueueManager();