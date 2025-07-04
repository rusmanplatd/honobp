import type { Context } from "hono";
import { HTTPException } from "hono/http-exception";
import { logger } from "./observability";
import { z } from "zod";

// Standard response type definitions
export interface SuccessResponse<T = unknown> {
  success: true;
  data: T;
  message?: string;
  requestId?: string;
}

export interface ErrorResponse {
  success: false;
  message: string;
  errors?: string[] | Record<string, string>;
  requestId?: string;
  code?: string;
}

export interface PaginatedResponse<T = unknown> {
  success: true;
  data: T[];
  pagination: {
    page: number;
    limit: number;
    total: number;
    totalPages: number;
  };
  requestId?: string;
}

// Standard response schemas for validation
export const successResponseSchema = z.object({
  success: z.literal(true),
  data: z.unknown(),
  message: z.string().optional(),
  requestId: z.string().optional(),
});

export const errorResponseSchema = z.object({
  success: z.literal(false),
  message: z.string(),
  errors: z.union([z.array(z.string()), z.record(z.string())]).optional(),
  requestId: z.string().optional(),
  code: z.string().optional(),
});

export const paginatedResponseSchema = z.object({
  success: z.literal(true),
  data: z.array(z.unknown()),
  pagination: z.object({
    page: z.number(),
    limit: z.number(),
    total: z.number(),
    totalPages: z.number(),
  }),
  requestId: z.string().optional(),
});

/**
 * Standard success response
 */
export function successResponse<T = unknown>(
  c: Context,
  data: T,
  status = 200,
  message?: string,
): Response {
  const response: SuccessResponse<T> = {
    success: true,
    data,
  };

  if (message) {
    response.message = message;
  }

  // Add request ID if available
  const requestId = c.get("requestId");
  if (requestId) {
    response.requestId = requestId;
  }

  return c.json(response, status);
}

/**
 * Standard error response
 */
export function errorResponse(
  c: Context,
  message: string,
  status = 500,
  errors?: string[] | Record<string, string>,
  code?: string,
): Response {
  const response: ErrorResponse = {
    success: false,
    message,
  };

  if (errors) {
    response.errors = errors;
  }

  if (code) {
    response.code = code;
  }

  // Add request ID if available
  const requestId = c.get("requestId");
  if (requestId) {
    response.requestId = requestId;
  }

  return c.json(response, status);
}

/**
 * Standard paginated response
 */
export function paginatedResponse<T = unknown>(
  c: Context,
  data: T[],
  pagination: {
    page: number;
    limit: number;
    total: number;
    totalPages: number;
  },
  status = 200,
): Response {
  const response: PaginatedResponse<T> = {
    success: true,
    data,
    pagination,
  };

  // Add request ID if available
  const requestId = c.get("requestId");
  if (requestId) {
    response.requestId = requestId;
  }

  return c.json(response, status);
}

/**
 * Standard not found response
 */
export function notFoundResponse(
  c: Context,
  message = "Resource not found",
  code = "NOT_FOUND",
): Response {
  return errorResponse(c, message, 404, undefined, code);
}

/**
 * Standard bad request response
 */
export function badRequestResponse(
  c: Context,
  message = "Bad request",
  errors?: string[] | Record<string, string>,
  code = "BAD_REQUEST",
): Response {
  return errorResponse(c, message, 400, errors, code);
}

/**
 * Standard unauthorized response
 */
export function unauthorizedResponse(
  c: Context,
  message = "Unauthorized",
  code = "UNAUTHORIZED",
): Response {
  return errorResponse(c, message, 401, undefined, code);
}

/**
 * Standard forbidden response
 */
export function forbiddenResponse(
  c: Context,
  message = "Forbidden",
  code = "FORBIDDEN",
): Response {
  return errorResponse(c, message, 403, undefined, code);
}

/**
 * Standard conflict response
 */
export function conflictResponse(
  c: Context,
  message = "Conflict",
  code = "CONFLICT",
): Response {
  return errorResponse(c, message, 409, undefined, code);
}

/**
 * Standard unprocessable entity response
 */
export function unprocessableEntityResponse(
  c: Context,
  message = "Unprocessable entity",
  errors?: string[] | Record<string, string>,
  code = "UNPROCESSABLE_ENTITY",
): Response {
  return errorResponse(c, message, 422, errors, code);
}

/**
 * Standard internal server error response
 */
export function internalServerErrorResponse(
  c: Context,
  message = "Internal server error",
  code = "INTERNAL_SERVER_ERROR",
): Response {
  return errorResponse(c, message, 500, undefined, code);
}

/**
 * Standard service unavailable response
 */
export function serviceUnavailableResponse(
  c: Context,
  message = "Service unavailable",
  code = "SERVICE_UNAVAILABLE",
): Response {
  return errorResponse(c, message, 503, undefined, code);
}

/**
 * Standard created response
 */
export function createdResponse<T = unknown>(
  c: Context,
  data: T,
  message?: string,
): Response {
  return successResponse(c, data, 201, message);
}

/**
 * Standard no content response
 */
export function noContentResponse(c: Context): Response {
  return c.json(null, 204);
}

/**
 * Validation error response
 */
export function validationErrorResponse(
  c: Context,
  error: z.ZodError | Error | string,
): Response {
  let message = "Validation failed";
  let errors: string[] | undefined = undefined;

  if (error instanceof z.ZodError) {
    message = "Validation failed";
    errors = error.errors.map((e) => {
      const path = e.path.join(".");
      return path ? `${path}: ${e.message}` : e.message;
    });
  } else if (error instanceof Error) {
    message = error.message;
  } else if (typeof error === "string") {
    message = error;
  }

  return badRequestResponse(c, message, errors, "VALIDATION_ERROR");
}

/**
 * Standardized error handler for controllers
 */
export function handleControllerError(
  c: Context,
  error: unknown,
  resourceName: string,
): Response {
  if (error instanceof HTTPException) {
    return errorResponse(c, error.message, error.status);
  }

  if (error instanceof z.ZodError) {
    return validationErrorResponse(c, error);
  }

  const errorMessage = error instanceof Error ? error.message : "Unknown error";

  // Log the error
  logger.error(`Error in ${resourceName}:`, {
    error: errorMessage,
    stack: error instanceof Error ? error.stack : undefined,
    requestId: c.get("requestId"),
    userId: c.get("userId"),
    tenantId: c.get("tenantId"),
    path: c.req.path,
    method: c.req.method,
  });

  return internalServerErrorResponse(c, `Failed to process ${resourceName}`);
}
