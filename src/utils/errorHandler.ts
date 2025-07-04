import type { Context } from "hono";
import { env } from "../config/env";
import { logger, tracing } from "./observability";
import { getCache } from "./cache";

// Error types
export enum ErrorType {
  VALIDATION_ERROR = "VALIDATION_ERROR",
  AUTHENTICATION_ERROR = "AUTHENTICATION_ERROR",
  AUTHORIZATION_ERROR = "AUTHORIZATION_ERROR",
  NOT_FOUND_ERROR = "NOT_FOUND_ERROR",
  CONFLICT_ERROR = "CONFLICT_ERROR",
  RATE_LIMIT_ERROR = "RATE_LIMIT_ERROR",
  INTERNAL_SERVER_ERROR = "INTERNAL_SERVER_ERROR",
  BAD_REQUEST_ERROR = "BAD_REQUEST_ERROR",
  EXTERNAL_SERVICE_ERROR = "EXTERNAL_SERVICE_ERROR",
  NETWORK_ERROR = "NETWORK_ERROR",
  TIMEOUT_ERROR = "TIMEOUT_ERROR",
  CIRCUIT_BREAKER_ERROR = "CIRCUIT_BREAKER_ERROR",
  MAINTENANCE_ERROR = "MAINTENANCE_ERROR",
}

// Error severity levels
export enum ErrorSeverity {
  LOW = "low",
  MEDIUM = "medium",
  HIGH = "high",
  CRITICAL = "critical",
}

// Enhanced error response structure
interface ErrorResponse {
  success: false;
  error: {
    type: ErrorType;
    message: string;
    code?: string;
    details?: unknown;
    path?: string;
    timestamp: string;
    requestId?: string;
    suggestion?: string;
    retryAfter?: number;
    supportContact?: string;
  };
  requestId?: string;
  traceId?: string;
}

// Error recovery strategies
interface ErrorRecoveryStrategy {
  canRecover: (error: Error) => boolean;
  recover: (error: Error, context: Context) => Promise<any>;
  maxAttempts: number;
}

// Error monitoring and alerting
class ErrorMonitor {
  private errorCounts: Map<string, number> = new Map();
  private errorThresholds: Map<ErrorType, number> = new Map();
  private alertCallbacks: Array<(error: Error, context: Context) => void> = [];

  constructor() {
    this.setupDefaultThresholds();
    this.startMonitoring();
  }

  private setupDefaultThresholds(): void {
    this.errorThresholds.set(ErrorType.INTERNAL_SERVER_ERROR, 10); // 10 per minute
    this.errorThresholds.set(ErrorType.EXTERNAL_SERVICE_ERROR, 20); // 20 per minute
    this.errorThresholds.set(ErrorType.TIMEOUT_ERROR, 15); // 15 per minute
    this.errorThresholds.set(ErrorType.AUTHENTICATION_ERROR, 50); // 50 per minute
    this.errorThresholds.set(ErrorType.RATE_LIMIT_ERROR, 100); // 100 per minute
  }

  recordError(errorType: ErrorType, error: Error, context: Context): void {
    const key = `${errorType}:${Date.now() - (Date.now() % 60000)}`; // Per minute bucket
    const count = this.errorCounts.get(key) || 0;
    this.errorCounts.set(key, count + 1);

    // Check thresholds
    const threshold = this.errorThresholds.get(errorType);
    if (threshold && count + 1 >= threshold) {
      this.triggerAlert(errorType, error, context, count + 1);
    }

    // Log error with enhanced context
    this.logError(errorType, error, context);
  }

  private triggerAlert(
    errorType: ErrorType,
    error: Error,
    context: Context,
    count: number,
  ): void {
    const alertData = {
      type: errorType,
      error: error.message,
      count,
      threshold: this.errorThresholds.get(errorType),
      path: context.req.path,
      method: context.req.method,
      userAgent: context.req.header("user-agent"),
      timestamp: new Date().toISOString(),
    };

    logger.error("Error threshold exceeded - Alert triggered", alertData);

    // Execute alert callbacks
    this.alertCallbacks.forEach((callback) => {
      try {
        callback(error, context);
      } catch (callbackError) {
        logger.error("Alert callback failed", { callbackError });
      }
    });
  }

  private logError(errorType: ErrorType, error: Error, context: Context): void {
    const severity = this.getErrorSeverity(errorType);
    const logLevel =
      severity === ErrorSeverity.CRITICAL
        ? "error"
        : severity === ErrorSeverity.HIGH
          ? "error"
          : "warn";

    logger[logLevel]("Error recorded", {
      type: errorType,
      severity,
      message: error.message,
      stack: error.stack,
      path: context.req.path,
      method: context.req.method,
      userAgent: context.req.header("user-agent"),
      userId: context.get("userId"),
      tenantId: context.get("tenantId"),
      requestId: context.get("requestId"),
      timestamp: new Date().toISOString(),
    });
  }

  private getErrorSeverity(errorType: ErrorType): ErrorSeverity {
    switch (errorType) {
      case ErrorType.INTERNAL_SERVER_ERROR:
      case ErrorType.EXTERNAL_SERVICE_ERROR:
        return ErrorSeverity.CRITICAL;
      case ErrorType.TIMEOUT_ERROR:
      case ErrorType.CIRCUIT_BREAKER_ERROR:
        return ErrorSeverity.HIGH;
      case ErrorType.AUTHENTICATION_ERROR:
      case ErrorType.AUTHORIZATION_ERROR:
        return ErrorSeverity.MEDIUM;
      default:
        return ErrorSeverity.LOW;
    }
  }

  addAlertCallback(callback: (error: Error, context: Context) => void): void {
    this.alertCallbacks.push(callback);
  }

  private startMonitoring(): void {
    // Clean up old error counts every minute
    setInterval(() => {
      const now = Date.now();
      const cutoff = now - 5 * 60 * 1000; // Keep 5 minutes of data

      for (const [key] of this.errorCounts) {
        const parts = key.split(":");
        if (parts.length > 1) {
          const timestamp = parseInt(parts[1] || "0");
          if (timestamp < cutoff) {
            this.errorCounts.delete(key);
          }
        }
      }
    }, 60000);
  }
}

// Error recovery manager
class ErrorRecoveryManager {
  private strategies: ErrorRecoveryStrategy[] = [];
  private attemptCounts: Map<string, number> = new Map();

  constructor() {
    this.setupDefaultStrategies();
  }

  private setupDefaultStrategies(): void {
    // Network error recovery
    this.addStrategy({
      canRecover: (error) =>
        error.message.includes("network") ||
        error.message.includes("timeout") ||
        error.message.includes("connection") ||
        (error instanceof Error && error.name === "NetworkError"),
      recover: async (error, context) => {
        // Implement retry logic with exponential backoff
        const attempt =
          this.attemptCounts.get(`${error.message}:${context.req.path}`) || 0;
        const delayMs = Math.min(1000 * Math.pow(2, attempt), 10000); // Exponential backoff with max 10s

        logger.info("Applying network error recovery strategy", {
          error: error.message,
          attempt: attempt + 1,
          delayMs,
          path: context.req.path,
        });

        await new Promise((resolve) => setTimeout(resolve, delayMs));

        // Retry the original request
        try {
          const originalUrl = context.req.url;
          const originalMethod = context.req.method;
          const originalBody = await context.req.json().catch(() => null);

          // Convert headers to plain object
          const originalHeaders: Record<string, string> = {};
          context.req.headers.forEach((value, key) => {
            originalHeaders[key] = value;
          });

          // Remove headers that might cause issues with retry
          delete originalHeaders["if-none-match"];
          delete originalHeaders["if-modified-since"];

          // Create a new request
          const retryRequest = new Request(originalUrl, {
            method: originalMethod,
            headers: originalHeaders,
            body: originalBody ? JSON.stringify(originalBody) : undefined,
          });

          // Execute the retry request
          const response = await fetch(retryRequest);

          if (response.ok) {
            return await response.json();
          }

          throw new Error(`Retry failed with status ${response.status}`);
        } catch (retryError) {
          logger.error("Network error recovery retry failed", {
            originalError: error.message,
            retryError:
              retryError instanceof Error
                ? retryError.message
                : "Unknown error",
          });
          throw retryError;
        }
      },
      maxAttempts: 3,
    });

    // External service error recovery
    this.addStrategy({
      canRecover: (error) =>
        error.message.includes("external service") ||
        (error instanceof Error && error.name === "ExternalServiceError") ||
        ("type" in error &&
          (error as any).type === ErrorType.EXTERNAL_SERVICE_ERROR),
      recover: async (error, context) => {
        // Get cache instance
        const cache = getCache();
        const cacheKey = `recovery:${context.req.path}`;

        logger.info("Applying external service recovery strategy", {
          error: error.message,
          path: context.req.path,
          strategy: "cache-fallback",
        });

        // Try to get cached response
        const cachedData = await cache.get(cacheKey);
        if (cachedData) {
          logger.info("Retrieved fallback data from cache", {
            path: context.req.path,
          });

          return {
            data: cachedData,
            recovered: true,
            source: "cache",
            timestamp: new Date(),
          };
        }

        // If no cached data, try alternative service if available
        if (context.get("alternativeServiceUrl")) {
          try {
            const alternativeUrl = context.get("alternativeServiceUrl");
            logger.info("Attempting to use alternative service", {
              originalPath: context.req.path,
              alternativeUrl,
            });

            const response = await fetch(alternativeUrl);
            if (response.ok) {
              const data = await response.json();
              return {
                data,
                recovered: true,
                source: "alternative-service",
                timestamp: new Date(),
              };
            }
          } catch (altError) {
            logger.error("Alternative service also failed", {
              originalError: error.message,
              alternativeError:
                altError instanceof Error ? altError.message : "Unknown error",
            });
          }
        }

        // If all recovery methods fail, throw the original error
        throw error;
      },
      maxAttempts: 2,
    });

    // Database connection error recovery
    this.addStrategy({
      canRecover: (error) =>
        error.message.includes("database") ||
        error.message.includes("connection") ||
        error.message.includes("sql") ||
        (error instanceof Error && error.name === "DatabaseError"),
      recover: async (error, context) => {
        const attempt =
          this.attemptCounts.get(`${error.message}:${context.req.path}`) || 0;

        logger.info("Applying database error recovery strategy", {
          error: error.message,
          attempt: attempt + 1,
          path: context.req.path,
        });

        // Wait before retry with increasing delays
        await new Promise((resolve) =>
          setTimeout(resolve, 500 * (attempt + 1)),
        );

        try {
          // Check if we have a db reconnect function in the context
          const reconnect = context.get("dbReconnect");
          if (typeof reconnect === "function") {
            await reconnect();
            logger.info("Database connection reestablished", {
              path: context.req.path,
            });
          }

          // Return signal to retry the original operation
          return { retry: true };
        } catch (reconnectError) {
          logger.error("Database reconnection failed", {
            originalError: error.message,
            reconnectError:
              reconnectError instanceof Error
                ? reconnectError.message
                : "Unknown error",
          });
          throw reconnectError;
        }
      },
      maxAttempts: 3,
    });
  }

  addStrategy(strategy: ErrorRecoveryStrategy): void {
    this.strategies.push(strategy);
  }

  async attemptRecovery(error: Error, context: Context): Promise<any> {
    const errorKey = `${error.message}:${context.req.path}`;
    const attempts = this.attemptCounts.get(errorKey) || 0;

    for (const strategy of this.strategies) {
      if (strategy.canRecover(error) && attempts < strategy.maxAttempts) {
        try {
          this.attemptCounts.set(errorKey, attempts + 1);
          const result = await strategy.recover(error, context);

          // Reset attempt count on successful recovery
          this.attemptCounts.delete(errorKey);

          logger.info("Error recovery successful", {
            error: error.message,
            attempts: attempts + 1,
            strategy: strategy.constructor.name,
          });

          return result;
        } catch (recoveryError) {
          logger.warn("Error recovery failed", {
            originalError: error.message,
            recoveryError:
              recoveryError instanceof Error
                ? recoveryError.message
                : "Unknown",
            attempts: attempts + 1,
          });
        }
      }
    }

    return null; // No recovery possible
  }
}

// Enhanced error handler with user-friendly messages
class UserFriendlyErrorMapper {
  private errorMessages: Map<
    ErrorType,
    (error: Error, context: Context) => string
  > = new Map();
  private suggestions: Map<ErrorType, string> = new Map();

  constructor() {
    this.setupDefaultMessages();
    this.setupSuggestions();
  }

  private setupDefaultMessages(): void {
    this.errorMessages.set(
      ErrorType.AUTHENTICATION_ERROR,
      () => "Your session has expired or is invalid. Please log in again.",
    );

    this.errorMessages.set(
      ErrorType.AUTHORIZATION_ERROR,
      () =>
        "You don't have permission to access this resource. Contact your administrator if you believe this is an error.",
    );

    this.errorMessages.set(
      ErrorType.VALIDATION_ERROR,
      (error) => `The information provided is invalid: ${error.message}`,
    );

    this.errorMessages.set(
      ErrorType.RATE_LIMIT_ERROR,
      () =>
        "You're making requests too quickly. Please wait a moment and try again.",
    );

    this.errorMessages.set(
      ErrorType.NOT_FOUND_ERROR,
      () => "The requested resource could not be found.",
    );

    this.errorMessages.set(
      ErrorType.CONFLICT_ERROR,
      () =>
        "This action conflicts with the current state. Please refresh and try again.",
    );

    this.errorMessages.set(
      ErrorType.EXTERNAL_SERVICE_ERROR,
      () =>
        "We're experiencing issues with an external service. Please try again later.",
    );

    this.errorMessages.set(
      ErrorType.TIMEOUT_ERROR,
      () => "The request took too long to process. Please try again.",
    );

    this.errorMessages.set(
      ErrorType.MAINTENANCE_ERROR,
      () =>
        "The system is currently under maintenance. Please try again later.",
    );
  }

  private setupSuggestions(): void {
    this.suggestions.set(
      ErrorType.AUTHENTICATION_ERROR,
      "Try refreshing the page or clearing your browser cache",
    );

    this.suggestions.set(
      ErrorType.AUTHORIZATION_ERROR,
      "Contact your system administrator to request access",
    );

    this.suggestions.set(
      ErrorType.RATE_LIMIT_ERROR,
      "Wait a few moments before making another request",
    );

    this.suggestions.set(
      ErrorType.EXTERNAL_SERVICE_ERROR,
      "Check our status page for known issues",
    );

    this.suggestions.set(
      ErrorType.TIMEOUT_ERROR,
      "Try breaking your request into smaller parts",
    );
  }

  getUserFriendlyMessage(
    errorType: ErrorType,
    error: Error,
    context: Context,
  ): string {
    const messageGenerator = this.errorMessages.get(errorType);
    return messageGenerator ? messageGenerator(error, context) : error.message;
  }

  getSuggestion(errorType: ErrorType): string | undefined {
    return this.suggestions.get(errorType);
  }
}

// Initialize global instances
const errorMonitor = new ErrorMonitor();
const recoveryManager = new ErrorRecoveryManager();
const friendlyMapper = new UserFriendlyErrorMapper();

/**
 * Generate a unique request ID
 */
export function generateRequestId(): string {
  return `req_${Date.now()}_${Math.random().toString(36).substring(2, 15)}`;
}

/**
 * Enhanced global error handler for the application
 */
export function errorHandler(err: Error, c: Context) {
  // Get request details
  const method = c.req.method;
  const path = c.req.path;
  const requestId = c.get("requestId") || generateRequestId();
  const traceId = c.get("traceId");

  // Default error type and status
  let errorType = ErrorType.INTERNAL_SERVER_ERROR;
  let status = 500;
  let message = "An unexpected error occurred";
  let code: string | undefined = undefined;
  let details: unknown = undefined;
  let retryAfter: number | undefined = undefined;

  // Add tracing info
  tracing.setSpanError(err);

  // Handle known error types
  if ("status" in err) {
    status = (err as any).status;
  }

  if ("type" in err) {
    errorType = (err as any).type;
  }

  if ("code" in err) {
    code = (err as any).code;
  }

  if ("details" in err) {
    details = (err as any).details;
  }

  if ("retryAfter" in err) {
    retryAfter = (err as any).retryAfter;
  }

  // Map HTTP status codes to error types
  if (status === 400) {
    errorType = ErrorType.BAD_REQUEST_ERROR;
  } else if (status === 401) {
    errorType = ErrorType.AUTHENTICATION_ERROR;
  } else if (status === 403) {
    errorType = ErrorType.AUTHORIZATION_ERROR;
  } else if (status === 404) {
    errorType = ErrorType.NOT_FOUND_ERROR;
  } else if (status === 409) {
    errorType = ErrorType.CONFLICT_ERROR;
  } else if (status === 429) {
    errorType = ErrorType.RATE_LIMIT_ERROR;
    retryAfter = retryAfter || 60; // Default to 60 seconds
  } else if (status === 503) {
    errorType = ErrorType.MAINTENANCE_ERROR;
  } else if (status >= 500) {
    errorType = ErrorType.INTERNAL_SERVER_ERROR;
  }

  // Get user-friendly message
  const userFriendlyMessage = friendlyMapper.getUserFriendlyMessage(
    errorType,
    err,
    c,
  );
  const suggestion = friendlyMapper.getSuggestion(errorType);

  // Record error for monitoring
  errorMonitor.recordError(errorType, err, c);

  // Build error response
  const errorResponse: ErrorResponse = {
    success: false,
    error: {
      type: errorType,
      message: userFriendlyMessage,
      timestamp: new Date().toISOString(),
      suggestion,
    },
  };

  // Add optional fields if available
  if (code) {
    errorResponse.error.code = code;
  }

  if (details && env.NODE_ENV !== "production") {
    errorResponse.error.details = details;
  }

  if (path) {
    errorResponse.error.path = path;
  }

  if (requestId) {
    errorResponse.requestId = requestId;
    errorResponse.error.requestId = requestId;
  }

  if (traceId) {
    errorResponse.traceId = traceId;
  }

  if (retryAfter) {
    errorResponse.error.retryAfter = retryAfter;
    c.header("Retry-After", retryAfter.toString());
  }

  // Add support contact for critical errors
  if (
    errorType === ErrorType.INTERNAL_SERVER_ERROR ||
    errorType === ErrorType.EXTERNAL_SERVICE_ERROR
  ) {
    errorResponse.error.supportContact = "support@example.com";
  }

  // Return the error response
  return c.json(errorResponse, status);
}

/**
 * Async error handler with recovery attempts
 */
export async function asyncErrorHandler(err: Error, c: Context) {
  // First, try to recover from the error
  const recoveryResult = await recoveryManager.attemptRecovery(err, c);

  if (recoveryResult !== null) {
    // Recovery successful, return the recovered result
    return c.json({ success: true, data: recoveryResult });
  }

  // Recovery failed or not possible, use standard error handler
  return errorHandler(err, c);
}

/**
 * Add custom error recovery strategy
 */
export function addErrorRecoveryStrategy(
  strategy: ErrorRecoveryStrategy,
): void {
  recoveryManager.addStrategy(strategy);
}

/**
 * Add custom error monitoring callback
 */
export function addErrorMonitoringCallback(
  callback: (error: Error, context: Context) => void,
): void {
  errorMonitor.addAlertCallback(callback);
}

/**
 * Create a custom error with enhanced properties
 */
export function createError(
  type: ErrorType,
  message: string,
  options: {
    status?: number;
    code?: string;
    details?: unknown;
    retryAfter?: number;
    cause?: Error;
  } = {},
): Error {
  const error = new Error(message) as any;
  error.type = type;
  error.status = options.status || 500;

  if (options.code) error.code = options.code;
  if (options.details) error.details = options.details;
  if (options.retryAfter) error.retryAfter = options.retryAfter;
  if (options.cause) error.cause = options.cause;

  return error;
}
