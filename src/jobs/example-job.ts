import { logger } from "../utils/observability";
import * as jobService from "../services/job.service";
import { JobPriority } from "../utils/queue";

// Define job data interface
interface EmailJobData {
  to: string;
  subject: string;
  body: string;
}

/**
 * Example job processor for sending emails
 */
export async function processEmailJob(data: EmailJobData): Promise<boolean> {
  logger.info(`Processing email job to: ${data.to}`, {
    subject: data.subject,
  });

  try {
    // Simulate email sending
    await new Promise((resolve) => setTimeout(resolve, 1000));

    logger.info(`Email sent to ${data.to}`, {
      subject: data.subject,
    });

    return true;
  } catch (error) {
    logger.error(`Failed to send email to ${data.to}`, {
      error: error instanceof Error ? error.message : "Unknown error",
      subject: data.subject,
    });

    // Re-throw to trigger job retry
    throw error;
  }
}

/**
 * Example job for data processing
 */
export async function processDataJob(data: any): Promise<any> {
  logger.info(`Processing data job`, {
    dataType: data.type,
    dataSize: data.size,
  });

  try {
    // Simulate data processing
    await new Promise((resolve) => setTimeout(resolve, 2000));

    // Example result
    const result = {
      processed: true,
      itemsProcessed: data.size,
      timestamp: new Date().toISOString(),
    };

    logger.info(`Data processing completed`, {
      dataType: data.type,
      itemsProcessed: data.size,
    });

    return result;
  } catch (error) {
    logger.error(`Failed to process data`, {
      error: error instanceof Error ? error.message : "Unknown error",
      dataType: data.type,
    });

    // Re-throw to trigger job retry
    throw error;
  }
}

/**
 * Register job processors
 */
export function registerJobProcessors(): void {
  // Register email job processor
  jobService.registerJobProcessor("email", "send", processEmailJob);

  // Register data processing job
  jobService.registerJobProcessor("data", "process", processDataJob);

  logger.info("Registered example job processors");
}

/**
 * Create an example email job
 */
export async function createExampleEmailJob(
  to: string,
  subject: string,
  body: string,
  options?: { priority?: JobPriority; delay?: number },
): Promise<string> {
  return jobService.createJob(
    "email",
    "send",
    {
      to,
      subject,
      body,
    },
    options,
  );
}

/**
 * Create an example data processing job
 */
export async function createExampleDataJob(
  type: string,
  size: number,
  options?: { priority?: JobPriority; delay?: number },
): Promise<string> {
  return jobService.createJob(
    "data",
    "process",
    {
      type,
      size,
    },
    options,
  );
}
