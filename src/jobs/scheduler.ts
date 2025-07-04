import { logger } from "../utils/observability";
import { cleanupExpiredTokens } from "./cleanup-tokens";
import { cleanupWebSocketDevices } from "./cleanup-websocket-devices";

// Job interfaces
interface ScheduledJob {
  name: string;
  interval: number; // in milliseconds
  fn: () => Promise<void>;
  lastRun?: Date;
  timeout?: NodeJS.Timeout;
  priority: JobPriority;
  retryConfig: RetryConfig;
  dependencies: string[];
  maxRunTime: number;
  enabled: boolean;
  metadata: Record<string, any>;
}

interface RetryConfig {
  maxAttempts: number;
  backoffStrategy: "fixed" | "exponential" | "linear";
  baseDelay: number;
  maxDelay: number;
  retryCondition?: (error: Error) => boolean;
}

interface JobExecution {
  jobName: string;
  startTime: Date;
  endTime?: Date;
  status: "running" | "completed" | "failed" | "timeout";
  attempt: number;
  error?: Error;
  duration?: number;
  result?: any;
}

interface JobMetrics {
  totalExecutions: number;
  successfulExecutions: number;
  failedExecutions: number;
  averageExecutionTime: number;
  lastExecutionTime?: Date;
  successRate: number;
  retryRate: number;
}

enum JobPriority {
  LOW = 1,
  NORMAL = 2,
  HIGH = 3,
  CRITICAL = 4,
}

class JobScheduler {
  private jobs: Map<string, ScheduledJob> = new Map();
  private executionHistory: Map<string, JobExecution[]> = new Map();
  private jobMetrics: Map<string, JobMetrics> = new Map();
  private isRunning = false;
  private maxConcurrentJobs = 5;
  private runningJobs = new Set<string>();
  private jobQueue: Array<{
    jobName: string;
    priority: number;
    scheduledAt: Date;
  }> = [];
  private metricsTimer: NodeJS.Timeout | null = null;

  /**
   * Register a job with configuration options
   */
  registerJob(
    name: string,
    interval: number,
    fn: () => Promise<void>,
    options: {
      priority?: JobPriority;
      retryConfig?: Partial<RetryConfig>;
      dependencies?: string[];
      maxRunTime?: number;
      enabled?: boolean;
      metadata?: Record<string, any>;
    } = {},
  ): void {
    const defaultRetryConfig: RetryConfig = {
      maxAttempts: 3,
      backoffStrategy: "exponential",
      baseDelay: 1000,
      maxDelay: 30000,
      retryCondition: (error) => !error.message.includes("FATAL"),
    };

    const job: ScheduledJob = {
      name,
      interval,
      fn,
      priority: options.priority || JobPriority.NORMAL,
      retryConfig: { ...defaultRetryConfig, ...options.retryConfig },
      dependencies: options.dependencies || [],
      maxRunTime: options.maxRunTime || 5 * 60 * 1000, // 5 minutes default
      enabled: options.enabled !== false,
      metadata: options.metadata || {},
    };

    this.jobs.set(name, job);
    this.initializeJobMetrics(name);

    logger.info(`Job registered: ${name}`, {
      interval: interval,
      priority: JobPriority[job.priority],
      maxRetries: job.retryConfig.maxAttempts,
      dependencies: job.dependencies,
      enabled: job.enabled,
    });
  }

  /**
   * Start the scheduler
   */
  start(): void {
    if (this.isRunning) {
      logger.warn("Job scheduler is already running");
      return;
    }

    this.isRunning = true;
    logger.info("Starting job scheduler", {
      totalJobs: this.jobs.size,
      enabledJobs: Array.from(this.jobs.values()).filter((job) => job.enabled)
        .length,
      maxConcurrentJobs: this.maxConcurrentJobs,
    });

    // Start each enabled job
    for (const [name, job] of this.jobs.entries()) {
      if (job.enabled) {
        this.scheduleJob(job);
      }
    }

    // Start metrics collection
    this.startMetricsCollection();

    // Start job queue processor
    this.startJobQueueProcessor();
  }

  /**
   * Stop the scheduler
   */
  stop(): void {
    if (!this.isRunning) {
      logger.warn("Job scheduler is not running");
      return;
    }

    logger.info("Stopping job scheduler");

    // Clear all timeouts
    for (const [name, job] of this.jobs.entries()) {
      if (job.timeout) {
        clearTimeout(job.timeout);
      }
    }

    // Stop metrics collection
    if (this.metricsTimer) {
      clearInterval(this.metricsTimer);
    }

    this.isRunning = false;
  }

  /**
   * Run a job immediately with execution tracking
   */
  async runJobNow(
    name: string,
    force = false,
  ): Promise<{ success: boolean; execution: JobExecution }> {
    const job = this.jobs.get(name);

    if (!job) {
      logger.warn(`Job not found: ${name}`);
      return {
        success: false,
        execution: {
          jobName: name,
          startTime: new Date(),
          endTime: new Date(),
          status: "failed",
          attempt: 1,
          error: new Error(`Job not found: ${name}`),
        },
      };
    }

    if (!job.enabled && !force) {
      logger.warn(`Job is disabled: ${name}`);
      return {
        success: false,
        execution: {
          jobName: name,
          startTime: new Date(),
          endTime: new Date(),
          status: "failed",
          attempt: 1,
          error: new Error(`Job is disabled: ${name}`),
        },
      };
    }

    // Check dependencies
    if (!force && !this.checkJobDependencies(job)) {
      logger.warn(`Job dependencies not met: ${name}`, {
        dependencies: job.dependencies,
      });
      return {
        success: false,
        execution: {
          jobName: name,
          startTime: new Date(),
          endTime: new Date(),
          status: "failed",
          attempt: 1,
          error: new Error(`Dependencies not met for job: ${name}`),
        },
      };
    }

    return this.executeJobWithRetry(job);
  }

  /**
   * Execute job with retry logic and monitoring
   */
  private async executeJobWithRetry(
    job: ScheduledJob,
  ): Promise<{ success: boolean; execution: JobExecution }> {
    let lastError: Error | null = null;

    for (let attempt = 1; attempt <= job.retryConfig.maxAttempts; attempt++) {
      const execution: JobExecution = {
        jobName: job.name,
        startTime: new Date(),
        status: "running",
        attempt,
      };

      try {
        // Add to running jobs
        this.runningJobs.add(job.name);

        logger.info(`Starting job execution: ${job.name}`, {
          attempt,
          maxAttempts: job.retryConfig.maxAttempts,
          priority: JobPriority[job.priority],
        });

        // Set up timeout
        const timeoutPromise = new Promise<never>((_, reject) => {
          setTimeout(() => {
            reject(new Error(`Job timeout after ${job.maxRunTime}ms`));
          }, job.maxRunTime);
        });

        // Execute job with timeout
        const result = await Promise.race([job.fn(), timeoutPromise]);

        // Job completed successfully
        execution.endTime = new Date();
        execution.status = "completed";
        execution.duration =
          execution.endTime.getTime() - execution.startTime.getTime();
        execution.result = result;

        job.lastRun = execution.endTime;

        // Update metrics
        this.updateJobMetrics(job.name, execution);

        // Store execution history
        this.storeExecutionHistory(execution);

        logger.info(`Job completed successfully: ${job.name}`, {
          duration: execution.duration + "ms",
          attempt,
        });

        return { success: true, execution };
      } catch (error) {
        lastError = error instanceof Error ? error : new Error(String(error));

        execution.endTime = new Date();
        execution.status = lastError.message.includes("timeout")
          ? "timeout"
          : "failed";
        execution.duration =
          execution.endTime.getTime() - execution.startTime.getTime();
        execution.error = lastError;

        // Update metrics
        this.updateJobMetrics(job.name, execution);

        // Store execution history
        this.storeExecutionHistory(execution);

        logger.error(`Job execution failed: ${job.name}`, {
          attempt,
          maxAttempts: job.retryConfig.maxAttempts,
          error: lastError.message,
          duration: execution.duration + "ms",
        });

        // Check if we should retry
        if (
          attempt < job.retryConfig.maxAttempts &&
          job.retryConfig.retryCondition &&
          job.retryConfig.retryCondition(lastError)
        ) {
          const delay = this.calculateRetryDelay(job.retryConfig, attempt);
          logger.info(`Retrying job in ${delay}ms: ${job.name}`);

          await new Promise((resolve) => setTimeout(resolve, delay));
        } else {
          break;
        }
      } finally {
        this.runningJobs.delete(job.name);
      }
    }

    return {
      success: false,
      execution: {
        jobName: job.name,
        startTime: new Date(),
        endTime: new Date(),
        status: "failed",
        attempt: job.retryConfig.maxAttempts,
        error: lastError || new Error("Unknown error"),
      },
    };
  }

  /**
   * Calculate retry delay based on strategy
   */
  private calculateRetryDelay(
    retryConfig: RetryConfig,
    attempt: number,
  ): number {
    let delay: number;

    switch (retryConfig.backoffStrategy) {
      case "fixed":
        delay = retryConfig.baseDelay;
        break;
      case "linear":
        delay = retryConfig.baseDelay * attempt;
        break;
      case "exponential":
      default:
        delay = retryConfig.baseDelay * Math.pow(2, attempt - 1);
        break;
    }

    return Math.min(delay, retryConfig.maxDelay);
  }

  /**
   * Check if job dependencies are satisfied
   */
  private checkJobDependencies(job: ScheduledJob): boolean {
    for (const depName of job.dependencies) {
      const depJob = this.jobs.get(depName);
      if (!depJob || !depJob.lastRun) {
        return false;
      }

      // Check if dependency ran recently enough
      const timeSinceLastRun = Date.now() - depJob.lastRun.getTime();
      if (timeSinceLastRun > depJob.interval * 2) {
        return false;
      }
    }

    return true;
  }

  /**
   * Job scheduling with priority and dependency checking
   */
  private scheduleJob(job: ScheduledJob): void {
    if (!this.isRunning || !job.enabled) return;

    // Schedule the job to run after the specified interval
    job.timeout = setTimeout(async () => {
      // Add to job queue with priority
      this.jobQueue.push({
        jobName: job.name,
        priority: job.priority,
        scheduledAt: new Date(),
      });

      // Sort queue by priority (highest first)
      this.jobQueue.sort((a, b) => b.priority - a.priority);

      // Schedule the next run
      this.scheduleJob(job);
    }, job.interval);
  }

  /**
   * Process job queue with concurrency control
   */
  private startJobQueueProcessor(): void {
    setInterval(async () => {
      if (
        this.jobQueue.length === 0 ||
        this.runningJobs.size >= this.maxConcurrentJobs
      ) {
        return;
      }

      const queueItem = this.jobQueue.shift();
      if (!queueItem) return;

      const job = this.jobs.get(queueItem.jobName);
      if (!job) return;

      // Execute job asynchronously
      this.executeJobWithRetry(job).catch((error) => {
        logger.error(`Job queue execution error: ${job.name}`, { error });
      });
    }, 1000); // Check queue every second
  }

  /**
   * Initialize metrics for a job
   */
  private initializeJobMetrics(jobName: string): void {
    this.jobMetrics.set(jobName, {
      totalExecutions: 0,
      successfulExecutions: 0,
      failedExecutions: 0,
      averageExecutionTime: 0,
      successRate: 0,
      retryRate: 0,
    });
  }

  /**
   * Update job metrics after execution
   */
  private updateJobMetrics(jobName: string, execution: JobExecution): void {
    const metrics = this.jobMetrics.get(jobName);
    if (!metrics) return;

    metrics.totalExecutions++;
    metrics.lastExecutionTime = execution.endTime;

    if (execution.status === "completed") {
      metrics.successfulExecutions++;
    } else {
      metrics.failedExecutions++;
    }

    if (execution.duration) {
      const totalTime =
        metrics.averageExecutionTime * (metrics.totalExecutions - 1) +
        execution.duration;
      metrics.averageExecutionTime = totalTime / metrics.totalExecutions;
    }

    metrics.successRate =
      metrics.successfulExecutions / metrics.totalExecutions;
    metrics.retryRate =
      (metrics.totalExecutions -
        metrics.successfulExecutions -
        metrics.failedExecutions) /
      metrics.totalExecutions;
  }

  /**
   * Store execution history
   */
  private storeExecutionHistory(execution: JobExecution): void {
    let history = this.executionHistory.get(execution.jobName);
    if (!history) {
      history = [];
      this.executionHistory.set(execution.jobName, history);
    }

    history.push(execution);

    // Keep only last 100 executions
    if (history.length > 100) {
      history.shift();
    }
  }

  /**
   * Start metrics collection
   */
  private startMetricsCollection(): void {
    this.metricsTimer = setInterval(
      () => {
        this.collectAndLogMetrics();
      },
      5 * 60 * 1000,
    ); // Every 5 minutes
  }

  /**
   * Collect and log metrics
   */
  private collectAndLogMetrics(): void {
    const overallMetrics = {
      totalJobs: this.jobs.size,
      enabledJobs: Array.from(this.jobs.values()).filter((job) => job.enabled)
        .length,
      runningJobs: this.runningJobs.size,
      queuedJobs: this.jobQueue.length,
    };

    logger.info("Job scheduler metrics", overallMetrics);

    // Log individual job metrics
    for (const [jobName, metrics] of this.jobMetrics.entries()) {
      if (metrics.totalExecutions > 0) {
        logger.debug(`Job metrics: ${jobName}`, {
          totalExecutions: metrics.totalExecutions,
          successRate: Math.round(metrics.successRate * 100) + "%",
          averageExecutionTime: Math.round(metrics.averageExecutionTime) + "ms",
          lastExecution: metrics.lastExecutionTime?.toISOString(),
        });
      }
    }
  }

  /**
   * Get job status
   */
  getJobStatus(name: string): {
    exists: boolean;
    enabled?: boolean;
    lastRun?: Date;
    nextRun?: Date;
    metrics?: JobMetrics;
    executionHistory?: JobExecution[];
    isRunning?: boolean;
  } {
    const job = this.jobs.get(name);

    if (!job) {
      return { exists: false };
    }

    const metrics = this.jobMetrics.get(name);
    const history = this.executionHistory.get(name);
    const nextRun = job.lastRun
      ? new Date(job.lastRun.getTime() + job.interval)
      : undefined;

    return {
      exists: true,
      enabled: job.enabled,
      lastRun: job.lastRun,
      nextRun,
      metrics,
      executionHistory: history?.slice(-10), // Last 10 executions
      isRunning: this.runningJobs.has(name),
    };
  }

  /**
   * Get all jobs status with information
   */
  getAllJobsStatus(): Array<{
    name: string;
    enabled: boolean;
    lastRun?: Date;
    nextRun?: Date;
    interval: number;
    priority: string;
    metrics: JobMetrics;
    isRunning: boolean;
    dependencies: string[];
  }> {
    return Array.from(this.jobs.values()).map((job) => {
      const metrics = this.jobMetrics.get(job.name) || {
        totalExecutions: 0,
        successfulExecutions: 0,
        failedExecutions: 0,
        averageExecutionTime: 0,
        successRate: 0,
        retryRate: 0,
      };

      const nextRun = job.lastRun
        ? new Date(job.lastRun.getTime() + job.interval)
        : undefined;

      return {
        name: job.name,
        enabled: job.enabled,
        lastRun: job.lastRun,
        nextRun,
        interval: job.interval,
        priority: JobPriority[job.priority],
        metrics,
        isRunning: this.runningJobs.has(job.name),
        dependencies: job.dependencies,
      };
    });
  }

  /**
   * Enable or disable a job
   */
  setJobEnabled(name: string, enabled: boolean): boolean {
    const job = this.jobs.get(name);
    if (!job) {
      return false;
    }

    job.enabled = enabled;

    if (enabled && this.isRunning) {
      this.scheduleJob(job);
    } else if (!enabled && job.timeout) {
      clearTimeout(job.timeout);
      job.timeout = undefined;
    }

    logger.info(`Job ${enabled ? "enabled" : "disabled"}: ${name}`);
    return true;
  }

  /**
   * Update job configuration
   */
  updateJobConfig(
    name: string,
    config: Partial<{
      interval: number;
      priority: JobPriority;
      retryConfig: Partial<RetryConfig>;
      maxRunTime: number;
      dependencies: string[];
    }>,
  ): boolean {
    const job = this.jobs.get(name);
    if (!job) {
      return false;
    }

    // Update configuration
    if (config.interval !== undefined) job.interval = config.interval;
    if (config.priority !== undefined) job.priority = config.priority;
    if (config.maxRunTime !== undefined) job.maxRunTime = config.maxRunTime;
    if (config.dependencies !== undefined)
      job.dependencies = config.dependencies;
    if (config.retryConfig) {
      job.retryConfig = { ...job.retryConfig, ...config.retryConfig };
    }

    // Reschedule if running
    if (this.isRunning && job.enabled) {
      if (job.timeout) {
        clearTimeout(job.timeout);
      }
      this.scheduleJob(job);
    }

    logger.info(`Job configuration updated: ${name}`, config);
    return true;
  }
}

// Create singleton instance
export const jobScheduler = new JobScheduler();

// Register jobs with configuration
export function initializeJobs(): void {
  // Token cleanup job
  jobScheduler.registerJob(
    "cleanup-tokens",
    60 * 60 * 1000, // 1 hour
    cleanupExpiredTokens,
    {
      priority: JobPriority.HIGH,
      retryConfig: {
        maxAttempts: 3,
        backoffStrategy: "exponential",
        baseDelay: 5000,
      },
      maxRunTime: 10 * 60 * 1000, // 10 minutes
      metadata: {
        description: "Clean up expired authentication tokens",
        category: "security",
      },
    },
  );

  // WebSocket cleanup job
  jobScheduler.registerJob(
    "cleanup-websocket-devices",
    24 * 60 * 60 * 1000, // 24 hours
    cleanupWebSocketDevices,
    {
      priority: JobPriority.NORMAL,
      retryConfig: {
        maxAttempts: 2,
        backoffStrategy: "linear",
        baseDelay: 10000,
      },
      maxRunTime: 15 * 60 * 1000, // 15 minutes
      dependencies: ["cleanup-tokens"], // Run after token cleanup
      metadata: {
        description: "Clean up inactive WebSocket device registrations",
        category: "maintenance",
      },
    },
  );

  logger.info("Jobs initialized");
}
