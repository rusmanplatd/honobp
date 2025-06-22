import type { Context } from 'hono';
import { env } from '../config/env';
import { logger, tracing } from './observability';

// Error types
export enum ErrorType {
  VALIDATION_ERROR = 'VALIDATION_ERROR',
  AUTHENTICATION_ERROR = 'AUTHENTICATION_ERROR',
  AUTHORIZATION_ERROR = 'AUTHORIZATION_ERROR',
  NOT_FOUND_ERROR = 'NOT_FOUND_ERROR',
  CONFLICT_ERROR = 'CONFLICT_ERROR',
  RATE_LIMIT_ERROR = 'RATE_LIMIT_ERROR',
  INTERNAL_SERVER_ERROR = 'INTERNAL_SERVER_ERROR',
  BAD_REQUEST_ERROR = 'BAD_REQUEST_ERROR',
  EXTERNAL_SERVICE_ERROR = 'EXTERNAL_SERVICE_ERROR',
}

// Error response structure
interface ErrorResponse {
  success: false;
  error: {
    type: ErrorType;
    message: string;
    code?: string;
    details?: unknown;
    path?: string;
  };
  requestId?: string;
}

/**
 * Generate a unique request ID
 */
export function generateRequestId(): string {
  return `req_${Date.now()}_${Math.random().toString(36).substring(2, 15)}`;
}

/**
 * Global error handler for the application
 */
export function errorHandler(err: Error, c: Context) {
  // Get request details
  const method = c.req.method;
  const path = c.req.path;
  const requestId = c.get('requestId');
  
  // Default error type and status
  let errorType = ErrorType.INTERNAL_SERVER_ERROR;
  let status = 500;
  let message = 'An unexpected error occurred';
  let code: string | undefined = undefined;
  let details: unknown = undefined;
  
  // Add tracing info
  tracing.setSpanError(err);
  
  // Handle known error types
  if ('status' in err) {
    status = (err as any).status;
  }
  
  if ('type' in err) {
    errorType = (err as any).type;
  }
  
  if ('code' in err) {
    code = (err as any).code;
  }
  
  if ('details' in err) {
    details = (err as any).details;
  }
  
  // Map HTTP status codes to error types
  if (status === 400) {
    errorType = ErrorType.BAD_REQUEST_ERROR;
    message = err.message || 'Bad Request';
  } else if (status === 401) {
    errorType = ErrorType.AUTHENTICATION_ERROR;
    message = err.message || 'Unauthorized';
  } else if (status === 403) {
    errorType = ErrorType.AUTHORIZATION_ERROR;
    message = err.message || 'Forbidden';
  } else if (status === 404) {
    errorType = ErrorType.NOT_FOUND_ERROR;
    message = err.message || 'Not Found';
  } else if (status === 409) {
    errorType = ErrorType.CONFLICT_ERROR;
    message = err.message || 'Conflict';
  } else if (status === 429) {
    errorType = ErrorType.RATE_LIMIT_ERROR;
    message = err.message || 'Too Many Requests';
  } else if (status >= 500) {
    errorType = ErrorType.INTERNAL_SERVER_ERROR;
    message = env.NODE_ENV === 'production' 
      ? 'Internal Server Error' 
      : err.message || 'Internal Server Error';
  }
  
  // Log the error
  const logLevel = status >= 500 ? 'error' : 'warn';
  logger[logLevel](`${errorType}: ${message}`, {
    error: err.message,
    stack: err.stack,
    status,
    method,
    path,
    requestId,
  });
  
  // Build error response
  const errorResponse: ErrorResponse = {
    success: false,
    error: {
      type: errorType,
      message,
    },
  };
  
  // Add optional fields if available
  if (code) {
    errorResponse.error.code = code;
  }
  
  if (details && env.NODE_ENV !== 'production') {
    errorResponse.error.details = details;
  }
  
  if (path) {
    errorResponse.error.path = path;
  }
  
  if (requestId) {
    errorResponse.requestId = requestId;
  }
  
  // Return the error response
  return c.json(errorResponse, status);
} 