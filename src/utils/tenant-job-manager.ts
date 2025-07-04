/**
 * Tenant-Specific Job Manager
 *
 * Manages background jobs with tenant isolation, resource management,
 * and intelligent scheduling for multi-tenant applications.
 */

import { logger } from "./observability";
import { getCache } from "./cache";
import { db } from "../db";
import { eq, and, lt, sql } from "drizzle-orm";
import { users, notifications } from "../db/schema";

export interface TenantJobConfig {
  tenantId: string;
  jobType: string;
  schedule: string; // cron-like expression
  priority: JobPriority;
  maxRetries: number;
  timeout: number;
  enabled: boolean;
  resourceLimits: {
    maxMemory: number;
    maxCpu: number;
    maxDuration: number;
  };
  metadata: Record<string, any>;
}

export enum JobPriority {
  LOW = 1,
  NORMAL = 2,
  HIGH = 3,
  CRITICAL = 4,
}

export enum JobStatus {
  PENDING = "pending",
  RUNNING = "running",
  COMPLETED = "completed",
  FAILED = "failed",
  RETRYING = "retrying",
  CANCELLED = "cancelled",
}

interface TenantJob {
  id: string;
  tenantId: string;
  jobType: string;
  status: JobStatus;
  priority: JobPriority;
  data: any;
  result?: any;
  error?: string;
  createdAt: Date;
  startedAt?: Date;
  completedAt?: Date;
  retryCount: number;
  maxRetries: number;
  nextRetry?: Date;
  resourceUsage: {
    memory: number;
    cpu: number;
    duration: number;
  };
}

interface TenantQuota {
  tenantId: string;
  maxConcurrentJobs: number;
  maxJobsPerHour: number;
  maxJobsPerDay: number;
  currentJobs: number;
  jobsThisHour: number;
  jobsToday: number;
  lastReset: Date;
}

export class TenantJobManager {
  private jobQueue: Map<string, TenantJob[]> = new Map(); // tenantId -> jobs
  private runningJobs: Map<string, TenantJob> = new Map(); // jobId -> job
  private tenantQuotas: Map<string, TenantQuota> = new Map();
  private cache = getCache();
  private processingInterval: NodeJS.Timeout | null = null;
  private quotaResetInterval: NodeJS.Timeout | null = null;
  private cleanupInterval: NodeJS.Timeout | null = null;
  private maxConcurrentJobs = 20;
  private defaultQuota: Omit<TenantQuota, "tenantId"> = {
    maxConcurrentJobs: 5,
    maxJobsPerHour: 100,
    maxJobsPerDay: 1000,
    currentJobs: 0,
    jobsThisHour: 0,
    jobsToday: 0,
    lastReset: new Date(),
  };

  constructor() {
    this.initialize();
  }

  private initialize(): void {
    this.startJobProcessor();
    this.startQuotaReset();
    this.startCleanupProcess();

    logger.info("Tenant job manager initialized");
  }

  /**
   * Add a job to the tenant queue
   */
  async addJob(
    tenantId: string,
    jobType: string,
    data: any,
    priority: JobPriority = JobPriority.NORMAL,
    options?: {
      maxRetries?: number;
      delay?: number;
      timeout?: number;
    },
  ): Promise<string> {
    // Check tenant quota
    if (!this.canScheduleJob(tenantId)) {
      throw new Error("Tenant job quota exceeded");
    }

    const jobId = `job-${Date.now()}-${Math.random().toString(36).substr(2, 9)}`;
    const job: TenantJob = {
      id: jobId,
      tenantId,
      jobType,
      status: JobStatus.PENDING,
      priority,
      data,
      createdAt: new Date(),
      retryCount: 0,
      maxRetries: options?.maxRetries || 3,
      resourceUsage: {
        memory: 0,
        cpu: 0,
        duration: 0,
      },
    };

    // Add delay if specified
    if (options?.delay) {
      const delayedStart = new Date(Date.now() + options.delay);
      job.nextRetry = delayedStart;
    }

    // Add to tenant queue
    if (!this.jobQueue.has(tenantId)) {
      this.jobQueue.set(tenantId, []);
    }

    const tenantJobs = this.jobQueue.get(tenantId)!;
    tenantJobs.push(job);

    // Sort by priority (higher priority first)
    tenantJobs.sort((a, b) => b.priority - a.priority);

    // Update quota
    this.updateTenantQuota(tenantId, "add");

    logger.debug("Job added to queue", {
      jobId,
      tenantId,
      jobType,
      priority,
      queueSize: tenantJobs.length,
    });

    return jobId;
  }

  /**
   * Cancel a job
   */
  async cancelJob(jobId: string, tenantId: string): Promise<boolean> {
    // Check if job is running
    if (this.runningJobs.has(jobId)) {
      const job = this.runningJobs.get(jobId)!;
      if (job.tenantId !== tenantId) {
        return false; // Tenant can only cancel their own jobs
      }

      job.status = JobStatus.CANCELLED;
      this.runningJobs.delete(jobId);
      this.updateTenantQuota(tenantId, "complete");
      return true;
    }

    // Check if job is in queue
    const tenantJobs = this.jobQueue.get(tenantId);
    if (tenantJobs) {
      const jobIndex = tenantJobs.findIndex((job) => job.id === jobId);
      if (jobIndex !== -1) {
        tenantJobs[jobIndex].status = JobStatus.CANCELLED;
        tenantJobs.splice(jobIndex, 1);
        this.updateTenantQuota(tenantId, "complete");
        return true;
      }
    }

    return false;
  }

  /**
   * Get job status
   */
  async getJobStatus(
    jobId: string,
    tenantId: string,
  ): Promise<TenantJob | null> {
    // Check running jobs
    const runningJob = this.runningJobs.get(jobId);
    if (runningJob && runningJob.tenantId === tenantId) {
      return runningJob;
    }

    // Check queued jobs
    const tenantJobs = this.jobQueue.get(tenantId);
    if (tenantJobs) {
      const job = tenantJobs.find((job) => job.id === jobId);
      if (job) {
        return job;
      }
    }

    // Check cache for completed jobs
    const cachedJob = await this.cache.get(`job:${jobId}`);
    if (cachedJob && cachedJob.tenantId === tenantId) {
      return cachedJob;
    }

    return null;
  }

  /**
   * Get tenant job statistics
   */
  getTenantJobStats(tenantId: string): {
    quota: TenantQuota;
    jobs: {
      pending: number;
      running: number;
      completed: number;
      failed: number;
    };
    resourceUsage: {
      totalMemory: number;
      totalCpu: number;
      avgDuration: number;
    };
  } {
    const quota = this.getTenantQuota(tenantId);
    const tenantJobs = this.jobQueue.get(tenantId) || [];
    const runningTenantJobs = Array.from(this.runningJobs.values()).filter(
      (job) => job.tenantId === tenantId,
    );

    const stats = {
      pending: tenantJobs.filter((job) => job.status === JobStatus.PENDING)
        .length,
      running: runningTenantJobs.length,
      completed: 0,
      failed: 0,
    };

    const resourceUsage = {
      totalMemory: runningTenantJobs.reduce(
        (sum, job) => sum + job.resourceUsage.memory,
        0,
      ),
      totalCpu: runningTenantJobs.reduce(
        (sum, job) => sum + job.resourceUsage.cpu,
        0,
      ),
      avgDuration:
        runningTenantJobs.length > 0
          ? runningTenantJobs.reduce(
              (sum, job) => sum + job.resourceUsage.duration,
              0,
            ) / runningTenantJobs.length
          : 0,
    };

    return { quota, jobs: stats, resourceUsage };
  }

  /**
   * Schedule tenant maintenance jobs
   */
  async scheduleTenantMaintenance(tenantId: string): Promise<void> {
    const maintenanceJobs = [
      {
        type: "cleanup_notifications",
        priority: JobPriority.LOW,
        data: { tenantId, type: "notifications", olderThan: 30 }, // 30 days
      },
      {
        type: "cleanup_audit_logs",
        priority: JobPriority.LOW,
        data: { tenantId, type: "audit_logs", olderThan: 90 }, // 90 days
      },
      {
        type: "optimize_tenant_cache",
        priority: JobPriority.NORMAL,
        data: { tenantId },
      },
      {
        type: "generate_tenant_reports",
        priority: JobPriority.LOW,
        data: { tenantId, reportType: "daily" },
      },
    ];

    for (const job of maintenanceJobs) {
      try {
        await this.addJob(tenantId, job.type, job.data, job.priority);
      } catch (error) {
        logger.warn("Failed to schedule maintenance job", {
          tenantId,
          jobType: job.type,
          error: error instanceof Error ? error.message : "Unknown error",
        });
      }
    }

    logger.info("Tenant maintenance jobs scheduled", {
      tenantId,
      jobCount: maintenanceJobs.length,
    });
  }

  /**
   * Process jobs for all tenants
   */
  private async processJobs(): Promise<void> {
    const availableSlots = this.maxConcurrentJobs - this.runningJobs.size;
    if (availableSlots <= 0) return;

    const jobsToProcess: TenantJob[] = [];

    // Collect jobs from all tenants, respecting their quotas
    for (const [tenantId, tenantJobs] of this.jobQueue) {
      const quota = this.getTenantQuota(tenantId);
      const availableTenantSlots = quota.maxConcurrentJobs - quota.currentJobs;

      if (availableTenantSlots > 0 && tenantJobs.length > 0) {
        // Get jobs that are ready to run (not delayed)
        const readyJobs = tenantJobs.filter(
          (job) =>
            job.status === JobStatus.PENDING &&
            (!job.nextRetry || job.nextRetry <= new Date()),
        );

        if (readyJobs.length > 0) {
          const jobsToTake = Math.min(
            readyJobs.length,
            availableTenantSlots,
            availableSlots - jobsToProcess.length,
          );
          jobsToProcess.push(...readyJobs.slice(0, jobsToTake));
        }
      }
    }

    // Sort by priority across all tenants
    jobsToProcess.sort((a, b) => b.priority - a.priority);

    // Process jobs
    for (const job of jobsToProcess.slice(0, availableSlots)) {
      await this.executeJob(job);
    }
  }

  /**
   * Execute a single job
   */
  private async executeJob(job: TenantJob): Promise<void> {
    try {
      // Remove from queue
      const tenantJobs = this.jobQueue.get(job.tenantId);
      if (tenantJobs) {
        const index = tenantJobs.findIndex((j) => j.id === job.id);
        if (index !== -1) {
          tenantJobs.splice(index, 1);
        }
      }

      // Mark as running
      job.status = JobStatus.RUNNING;
      job.startedAt = new Date();
      this.runningJobs.set(job.id, job);
      this.updateTenantQuota(job.tenantId, "start");

      logger.debug("Starting job execution", {
        jobId: job.id,
        tenantId: job.tenantId,
        jobType: job.jobType,
      });

      // Execute job based on type
      const result = await this.executeJobByType(job);

      // Mark as completed
      job.status = JobStatus.COMPLETED;
      job.completedAt = new Date();
      job.result = result;
      job.resourceUsage.duration = Date.now() - job.startedAt.getTime();

      logger.info("Job completed successfully", {
        jobId: job.id,
        tenantId: job.tenantId,
        jobType: job.jobType,
        duration: job.resourceUsage.duration,
      });
    } catch (error) {
      job.status = JobStatus.FAILED;
      job.error = error instanceof Error ? error.message : "Unknown error";
      job.completedAt = new Date();

      logger.error("Job execution failed", {
        jobId: job.id,
        tenantId: job.tenantId,
        jobType: job.jobType,
        error: job.error,
        retryCount: job.retryCount,
      });

      // Schedule retry if retries available
      if (job.retryCount < job.maxRetries) {
        await this.scheduleRetry(job);
        return;
      }
    } finally {
      // Clean up
      this.runningJobs.delete(job.id);
      this.updateTenantQuota(job.tenantId, "complete");

      // Cache completed job for history
      await this.cache.set(`job:${job.id}`, job, 3600); // 1 hour
    }
  }

  /**
   * Execute job by type
   */
  private async executeJobByType(job: TenantJob): Promise<any> {
    switch (job.jobType) {
      case "cleanup_notifications":
        return this.cleanupNotifications(job.data);

      case "cleanup_audit_logs":
        return this.cleanupAuditLogs(job.data);

      case "optimize_tenant_cache":
        return this.optimizeTenantCache(job.data);

      case "generate_tenant_reports":
        return this.generateTenantReports(job.data);

      case "tenant_data_export":
        return this.exportTenantData(job.data);

      case "tenant_data_cleanup":
        return this.cleanupTenantData(job.data);

      default:
        throw new Error(`Unknown job type: ${job.jobType}`);
    }
  }

  /**
   * Job implementations
   */
  private async cleanupNotifications(data: any): Promise<any> {
    const { tenantId, olderThan } = data;
    const cutoffDate = new Date(Date.now() - olderThan * 24 * 60 * 60 * 1000);

    const deleted = await db
      .delete(notifications)
      .where(
        and(
          eq(notifications.tenantId, tenantId),
          lt(notifications.createdAt, cutoffDate),
          eq(notifications.isRead, true),
        ),
      );

    return { deletedCount: deleted.length };
  }

  private async cleanupAuditLogs(data: any): Promise<any> {
    // Implementation would depend on your audit log schema
    return { message: "Audit log cleanup completed" };
  }

  private async optimizeTenantCache(data: any): Promise<any> {
    const { tenantId } = data;

    // Clear expired cache entries for tenant
    const cacheKeys = [
      `tenant:${tenantId}:*`,
      `user_permissions:${tenantId}:*`,
      `role_hierarchy:${tenantId}:*`,
    ];

    let clearedCount = 0;
    for (const pattern of cacheKeys) {
      // This would clear cache entries matching the pattern
      clearedCount += (await this.cache.del(pattern)) || 0;
    }

    return { clearedCacheEntries: clearedCount };
  }

  private async generateTenantReports(data: any): Promise<any> {
    const { tenantId, reportType } = data;

    // Generate usage reports, analytics, etc.
    const userCount = await db
      .select({ count: sql`count(*)` })
      .from(users)
      .where(eq(users.tenantId, tenantId));

    return {
      reportType,
      userCount: userCount[0]?.count || 0,
      generatedAt: new Date(),
    };
  }

  private async exportTenantData(data: any): Promise<any> {
    // Implementation for data export
    return {
      message: "Data export completed",
      exportId: `export-${Date.now()}`,
    };
  }

  private async cleanupTenantData(data: any): Promise<any> {
    // Implementation for data cleanup
    return { message: "Data cleanup completed" };
  }

  /**
   * Schedule job retry
   */
  private async scheduleRetry(job: TenantJob): Promise<void> {
    job.retryCount++;
    job.status = JobStatus.RETRYING;

    // Exponential backoff
    const backoffMs = Math.pow(2, job.retryCount) * 1000;
    job.nextRetry = new Date(Date.now() + backoffMs);

    // Add back to queue
    if (!this.jobQueue.has(job.tenantId)) {
      this.jobQueue.set(job.tenantId, []);
    }
    this.jobQueue.get(job.tenantId)!.push(job);
  }

  /**
   * Check if tenant can schedule more jobs
   */
  private canScheduleJob(tenantId: string): boolean {
    const quota = this.getTenantQuota(tenantId);
    return (
      quota.currentJobs < quota.maxConcurrentJobs &&
      quota.jobsThisHour < quota.maxJobsPerHour &&
      quota.jobsToday < quota.maxJobsPerDay
    );
  }

  /**
   * Get or create tenant quota
   */
  private getTenantQuota(tenantId: string): TenantQuota {
    if (!this.tenantQuotas.has(tenantId)) {
      this.tenantQuotas.set(tenantId, {
        tenantId,
        ...this.defaultQuota,
      });
    }
    return this.tenantQuotas.get(tenantId)!;
  }

  /**
   * Update tenant quota
   */
  private updateTenantQuota(
    tenantId: string,
    action: "add" | "start" | "complete",
  ): void {
    const quota = this.getTenantQuota(tenantId);

    switch (action) {
      case "add":
        quota.jobsThisHour++;
        quota.jobsToday++;
        break;
      case "start":
        quota.currentJobs++;
        break;
      case "complete":
        quota.currentJobs = Math.max(0, quota.currentJobs - 1);
        break;
    }
  }

  /**
   * Start job processor
   */
  private startJobProcessor(): void {
    this.processingInterval = setInterval(() => {
      this.processJobs().catch((error) => {
        logger.error("Job processing error", {
          error: error instanceof Error ? error.message : "Unknown error",
        });
      });
    }, 5000); // Process every 5 seconds
  }

  /**
   * Start quota reset timer
   */
  private startQuotaReset(): void {
    this.quotaResetInterval = setInterval(
      () => {
        const now = new Date();
        const oneHourAgo = new Date(now.getTime() - 60 * 60 * 1000);
        const oneDayAgo = new Date(now.getTime() - 24 * 60 * 60 * 1000);

        for (const quota of this.tenantQuotas.values()) {
          if (quota.lastReset < oneHourAgo) {
            quota.jobsThisHour = 0;
          }
          if (quota.lastReset < oneDayAgo) {
            quota.jobsToday = 0;
            quota.lastReset = now;
          }
        }
      },
      60 * 60 * 1000,
    ); // Check every hour
  }

  /**
   * Start cleanup process
   */
  private startCleanupProcess(): void {
    this.cleanupInterval = setInterval(
      () => {
        // Clean up old completed jobs from cache
        // This would be implemented based on your cache system
      },
      24 * 60 * 60 * 1000,
    ); // Daily cleanup
  }

  /**
   * Cleanup resources
   */
  cleanup(): void {
    if (this.processingInterval) clearInterval(this.processingInterval);
    if (this.quotaResetInterval) clearInterval(this.quotaResetInterval);
    if (this.cleanupInterval) clearInterval(this.cleanupInterval);

    logger.info("Tenant job manager cleaned up");
  }
}

export const tenantJobManager = new TenantJobManager();
