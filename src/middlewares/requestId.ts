import type { Context, Next } from "hono";
import { generateRequestId } from "../utils/errorHandler";
import { logger } from "../utils/observability";

/**
 * Middleware to add a request ID to each request
 * This helps with tracking requests across logs and responses
 */
export const requestIdMiddleware = async (c: Context, next: Next) => {
  // Check if request already has an ID from upstream
  const existingRequestId = c.req.header("x-request-id");

  // Use existing ID or generate a new one
  const requestId = existingRequestId || generateRequestId();

  // Set request ID in context for other middleware/handlers to use
  c.set("requestId", requestId);

  // Add request ID to response headers
  c.header("X-Request-ID", requestId);

  // Create request-specific logger
  const reqLogger = logger.withContext({ requestId });
  c.set("logger", reqLogger);

  // Log request with ID
  const method = c.req.method;
  const path = c.req.path;
  const userAgent = c.req.header("user-agent") || "unknown";
  const ip = c.req.header("x-forwarded-for") || c.env?.remoteAddr || "unknown";

  reqLogger.info(`${method} ${path}`, {
    ip,
    userAgent,
    path,
    method,
  });

  // Measure response time
  const startTime = Date.now();

  try {
    // Continue to next middleware
    await next();

    // Log response time
    const responseTime = Date.now() - startTime;
    const status = c.res.status;

    reqLogger.info(`${method} ${path} ${status} - ${responseTime}ms`, {
      status,
      responseTime,
      path,
      method,
    });
  } catch (error) {
    // Log error
    const responseTime = Date.now() - startTime;

    reqLogger.error(
      `Request error: ${error instanceof Error ? error.message : "Unknown error"}`,
      {
        error: error instanceof Error ? error.message : "Unknown error",
        stack: error instanceof Error ? error.stack : undefined,
        responseTime,
        path,
        method,
      },
    );

    // Re-throw the error to be handled by error handler
    throw error;
  }
};
