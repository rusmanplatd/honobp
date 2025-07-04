/**
 * Standard Response Types
 *
 * This file contains standardized response type definitions used across the application.
 * These types ensure consistency in API responses and improve type safety.
 */

// Base response interface
export interface BaseResponse {
  success: boolean;
  requestId?: string;
  timestamp?: string;
}

// Success response interface
export interface SuccessResponse<T = unknown> extends BaseResponse {
  success: true;
  data: T;
  message?: string;
}

// Error response interface
export interface ErrorResponse extends BaseResponse {
  success: false;
  message: string;
  errors?: string[] | Record<string, string>;
  code?: string;
  details?: Record<string, unknown>;
}

// Paginated response interface
export interface PaginatedResponse<T = unknown> extends BaseResponse {
  success: true;
  data: T[];
  pagination: {
    page: number;
    limit: number;
    total: number;
    totalPages: number;
    hasNext: boolean;
    hasPrevious: boolean;
  };
  message?: string;
}

// Bulk operation response interface
export interface BulkOperationResponse<T = unknown> extends BaseResponse {
  success: true;
  data: {
    processed: number;
    successful: number;
    failed: number;
    results: T[];
    errors?: Array<{
      id?: string;
      error: string;
      details?: Record<string, unknown>;
    }>;
  };
  message?: string;
}

// Analytics response interface
export interface AnalyticsResponse<T = unknown> extends BaseResponse {
  success: true;
  data: T;
  metadata: {
    period: string;
    timeRange: {
      start: string;
      end: string;
    };
    filters?: Record<string, unknown>;
    aggregation?: string;
  };
}

// Health check response interface
export interface HealthResponse extends BaseResponse {
  success: true;
  data: {
    status: "healthy" | "degraded" | "unhealthy";
    version: string;
    uptime: number;
    environment: string;
    timestamp: string;
    components: Record<
      string,
      {
        status: "healthy" | "degraded" | "unhealthy";
        latency?: number;
        details?: Record<string, unknown>;
      }
    >;
  };
}

// File upload response interface
export interface FileUploadResponse extends BaseResponse {
  success: true;
  data: {
    id: string;
    filename: string;
    originalName: string;
    mimeType: string;
    size: number;
    url?: string;
    thumbnailUrl?: string;
    metadata?: Record<string, unknown>;
  };
}

// Authentication response interface
export interface AuthResponse extends BaseResponse {
  success: true;
  data: {
    user: {
      id: string;
      name: string;
      email: string;
      tenantIds: string[];
      primaryTenantId?: string;
      roles: string[];
      permissions: string[];
    };
    tokens: {
      accessToken: string;
      refreshToken?: string;
      expiresIn: number;
      tokenType: string;
    };
    session?: {
      id: string;
      expiresAt: string;
    };
  };
}

// Notification response interface
export interface NotificationResponse extends BaseResponse {
  success: true;
  data: {
    id: string;
    title: string;
    content: string;
    type: string;
    channels: string[];
    isRead: boolean;
    createdAt: string;
    expiresAt?: string;
    metadata?: Record<string, unknown>;
  };
}

// Permission check response interface
export interface PermissionCheckResponse extends BaseResponse {
  success: true;
  data: {
    hasPermission: boolean;
    permissions: string[];
    roles: string[];
    context?: Record<string, unknown>;
    reason?: string;
  };
}

// Metrics response interface
export interface MetricsResponse extends BaseResponse {
  success: true;
  data: {
    metrics: Array<{
      name: string;
      value: number;
      unit?: string;
      timestamp: string;
      labels?: Record<string, string>;
    }>;
    summary: {
      total: number;
      average: number;
      min: number;
      max: number;
      period: string;
    };
  };
}

// Cache response interface
export interface CacheResponse<T = unknown> extends BaseResponse {
  success: true;
  data: {
    key: string;
    value: T;
    ttl?: number;
    tags?: string[];
    namespace?: string;
    hitRate?: number;
  } | null;
}

// Search response interface
export interface SearchResponse<T = unknown> extends BaseResponse {
  success: true;
  data: {
    results: T[];
    total: number;
    query: string;
    filters?: Record<string, unknown>;
    facets?: Record<
      string,
      Array<{
        value: string;
        count: number;
      }>
    >;
    suggestions?: string[];
    executionTime: number;
  };
  pagination?: {
    page: number;
    limit: number;
    totalPages: number;
    hasNext: boolean;
    hasPrevious: boolean;
  };
}

// Export response interface
export interface ExportResponse extends BaseResponse {
  success: true;
  data: {
    exportId: string;
    format: string;
    status: "pending" | "processing" | "completed" | "failed";
    downloadUrl?: string;
    expiresAt?: string;
    recordCount?: number;
    fileSize?: number;
    progress?: number;
  };
}

// Validation response interface
export interface ValidationResponse extends BaseResponse {
  success: boolean;
  data: {
    isValid: boolean;
    errors?: Array<{
      field: string;
      message: string;
      code?: string;
    }>;
    warnings?: Array<{
      field: string;
      message: string;
      code?: string;
    }>;
  };
}

// Status response interface (for async operations)
export interface StatusResponse extends BaseResponse {
  success: true;
  data: {
    id: string;
    status: "pending" | "processing" | "completed" | "failed" | "cancelled";
    progress?: number;
    message?: string;
    result?: unknown;
    error?: string;
    startedAt: string;
    completedAt?: string;
    estimatedCompletion?: string;
  };
}

// Common error codes
export const ErrorCodes = {
  // Authentication errors
  UNAUTHORIZED: "UNAUTHORIZED",
  FORBIDDEN: "FORBIDDEN",
  INVALID_CREDENTIALS: "INVALID_CREDENTIALS",
  TOKEN_EXPIRED: "TOKEN_EXPIRED",
  TOKEN_INVALID: "TOKEN_INVALID",

  // Validation errors
  VALIDATION_ERROR: "VALIDATION_ERROR",
  MISSING_REQUIRED_FIELD: "MISSING_REQUIRED_FIELD",
  INVALID_FORMAT: "INVALID_FORMAT",
  INVALID_VALUE: "INVALID_VALUE",

  // Resource errors
  NOT_FOUND: "NOT_FOUND",
  ALREADY_EXISTS: "ALREADY_EXISTS",
  CONFLICT: "CONFLICT",
  DUPLICATE_ENTRY: "DUPLICATE_ENTRY",

  // Business logic errors
  INSUFFICIENT_PERMISSIONS: "INSUFFICIENT_PERMISSIONS",
  QUOTA_EXCEEDED: "QUOTA_EXCEEDED",
  OPERATION_NOT_ALLOWED: "OPERATION_NOT_ALLOWED",
  DEPENDENCY_EXISTS: "DEPENDENCY_EXISTS",

  // System errors
  INTERNAL_SERVER_ERROR: "INTERNAL_SERVER_ERROR",
  SERVICE_UNAVAILABLE: "SERVICE_UNAVAILABLE",
  DATABASE_ERROR: "DATABASE_ERROR",
  EXTERNAL_SERVICE_ERROR: "EXTERNAL_SERVICE_ERROR",
  RATE_LIMIT_EXCEEDED: "RATE_LIMIT_EXCEEDED",

  // File errors
  FILE_TOO_LARGE: "FILE_TOO_LARGE",
  INVALID_FILE_TYPE: "INVALID_FILE_TYPE",
  FILE_UPLOAD_FAILED: "FILE_UPLOAD_FAILED",
  FILE_NOT_FOUND: "FILE_NOT_FOUND",

  // Cache errors
  CACHE_ERROR: "CACHE_ERROR",
  CACHE_MISS: "CACHE_MISS",
  CACHE_TIMEOUT: "CACHE_TIMEOUT",
} as const;

export type ErrorCode = (typeof ErrorCodes)[keyof typeof ErrorCodes];
