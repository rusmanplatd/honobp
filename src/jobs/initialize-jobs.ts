import { logger } from "../utils/observability";
import { jobScheduler } from "./scheduler";
import { cleanupExpiredTokens } from "./cleanup-tokens";
import { cleanupWebSocketDevices } from "./cleanup-websocket-devices";
import { registerJobProcessors } from "./example-job";
import { queueManager } from "../utils/queue";

/**
 * Initialize all jobs and queues
 */
export function initializeAllJobs(): void {
  // Register scheduled jobs
  jobScheduler.registerJob(
    "cleanup-tokens",
    60 * 60 * 1000,
    cleanupExpiredTokens,
  );
  jobScheduler.registerJob(
    "cleanup-websocket-devices",
    24 * 60 * 60 * 1000,
    cleanupWebSocketDevices,
  );

  // Start job scheduler
  jobScheduler.start();
  logger.info("Job scheduler started");

  // Register queue job processors
  registerJobProcessors();

  // Start all queues
  queueManager
    .startAll()
    .then(() => {
      logger.info("All queues started");
    })
    .catch((error) => {
      logger.error("Failed to start queues", {
        error: error instanceof Error ? error.message : "Unknown error",
      });
    });
}
