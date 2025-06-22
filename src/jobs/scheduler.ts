import { logger } from '../utils/observability';
import { cleanupExpiredTokens } from './cleanup-tokens';
import { cleanupWebSocketDevices } from './cleanup-websocket-devices';

interface ScheduledJob {
  name: string;
  interval: number; // in milliseconds
  fn: () => Promise<void>;
  lastRun?: Date;
  timeout?: NodeJS.Timeout;
}

class JobScheduler {
  private jobs: Map<string, ScheduledJob> = new Map();
  private isRunning = false;

  /**
   * Register a new job
   */
  registerJob(name: string, interval: number, fn: () => Promise<void>): void {
    this.jobs.set(name, { name, interval, fn });
    logger.info(`Registered job: ${name}, interval: ${interval}ms`);
  }

  /**
   * Start the scheduler
   */
  start(): void {
    if (this.isRunning) {
      logger.warn('Job scheduler is already running');
      return;
    }

    this.isRunning = true;
    logger.info('Starting job scheduler');

    // Start each job
    for (const [name, job] of this.jobs.entries()) {
      this.scheduleJob(job);
    }
  }

  /**
   * Stop the scheduler
   */
  stop(): void {
    if (!this.isRunning) {
      logger.warn('Job scheduler is not running');
      return;
    }

    logger.info('Stopping job scheduler');

    // Clear all timeouts
    for (const [name, job] of this.jobs.entries()) {
      if (job.timeout) {
        clearTimeout(job.timeout);
      }
    }

    this.isRunning = false;
  }

  /**
   * Schedule a job to run
   */
  private scheduleJob(job: ScheduledJob): void {
    if (!this.isRunning) return;

    // Schedule the job to run after the specified interval
    job.timeout = setTimeout(async () => {
      try {
        logger.debug(`Running job: ${job.name}`);
        job.lastRun = new Date();
        
        await job.fn();
        
        logger.debug(`Job completed: ${job.name}`);
      } catch (error) {
        logger.error(`Error running job: ${job.name}`, {
          error: error instanceof Error ? error.message : 'Unknown error',
          stack: error instanceof Error ? error.stack : undefined,
        });
      } finally {
        // Schedule the next run
        this.scheduleJob(job);
      }
    }, job.interval);
  }

  /**
   * Run a job immediately
   */
  async runJobNow(name: string): Promise<boolean> {
    const job = this.jobs.get(name);
    
    if (!job) {
      logger.warn(`Job not found: ${name}`);
      return false;
    }

    try {
      logger.info(`Running job immediately: ${name}`);
      job.lastRun = new Date();
      
      await job.fn();
      
      logger.info(`Job completed: ${name}`);
      return true;
    } catch (error) {
      logger.error(`Error running job: ${name}`, {
        error: error instanceof Error ? error.message : 'Unknown error',
        stack: error instanceof Error ? error.stack : undefined,
      });
      return false;
    }
  }

  /**
   * Get job status
   */
  getJobStatus(name: string): { exists: boolean; lastRun?: Date } {
    const job = this.jobs.get(name);
    
    if (!job) {
      return { exists: false };
    }

    return {
      exists: true,
      lastRun: job.lastRun,
    };
  }

  /**
   * Get all jobs status
   */
  getAllJobsStatus(): Array<{ name: string; lastRun?: Date; interval: number }> {
    return Array.from(this.jobs.values()).map(job => ({
      name: job.name,
      lastRun: job.lastRun,
      interval: job.interval,
    }));
  }
}

// Create singleton instance
export const jobScheduler = new JobScheduler();

// Register jobs
export function initializeJobs(): void {
  // Clean up expired tokens every hour
  jobScheduler.registerJob('cleanup-tokens', 60 * 60 * 1000, cleanupExpiredTokens);
  
  // Clean up inactive WebSocket devices once a day
  jobScheduler.registerJob('cleanup-websocket-devices', 24 * 60 * 60 * 1000, cleanupWebSocketDevices);
} 