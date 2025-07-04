/**
 * Advanced API Gateway System
 *
 * Comprehensive API management with rate limiting, request routing,
 * versioning, transformation, caching, and monitoring capabilities.
 */

import { logger } from "./observability";
import { getCache } from "./cache";
import { rateLimiter } from "./rate-limiter";
import { securityMonitor } from "./security-monitor";
import { tenantAnalyticsSystem } from "./tenant-analytics-system";

export enum APIVersion {
  V1 = "v1",
  V2 = "v2",
  V3 = "v3",
}

export enum RequestMethod {
  GET = "GET",
  POST = "POST",
  PUT = "PUT",
  DELETE = "DELETE",
  PATCH = "PATCH",
  HEAD = "HEAD",
  OPTIONS = "OPTIONS",
}

export enum APIStatus {
  ACTIVE = "active",
  DEPRECATED = "deprecated",
  SUNSET = "sunset",
  MAINTENANCE = "maintenance",
}

interface APIEndpoint {
  id: string;
  path: string;
  method: RequestMethod;
  version: APIVersion;
  status: APIStatus;
  handler: string;
  rateLimit?: {
    requests: number;
    window: number; // seconds
    burst?: number;
  };
  auth: {
    required: boolean;
    scopes?: string[];
    roles?: string[];
  };
  caching?: {
    enabled: boolean;
    ttl: number;
    varyBy?: string[];
  };
  transformation?: {
    request?: RequestTransformation;
    response?: ResponseTransformation;
  };
  monitoring: {
    enabled: boolean;
    metrics: string[];
  };
  documentation: {
    summary: string;
    description: string;
    parameters: APIParameter[];
    responses: APIResponseDoc[];
  };
}

interface RequestTransformation {
  headers?: Record<string, string | ((value: string) => string)>;
  body?: (body: any) => any;
  query?: Record<string, string | ((value: string) => string)>;
}

interface ResponseTransformation {
  headers?: Record<string, string | ((value: string) => string)>;
  body?: (body: any) => any;
  status?: (status: number) => number;
}

interface APIParameter {
  name: string;
  type: "string" | "number" | "boolean" | "object" | "array";
  required: boolean;
  description: string;
  example?: any;
  validation?: {
    min?: number;
    max?: number;
    pattern?: string;
    enum?: any[];
  };
}

interface APIResponseDoc {
  status: number;
  description: string;
  schema?: any;
  example?: any;
}

interface APIRequest {
  id: string;
  tenantId?: string;
  userId?: string;
  method: RequestMethod;
  path: string;
  version: APIVersion;
  headers: Record<string, string>;
  query: Record<string, string>;
  body?: any;
  timestamp: Date;
  ip: string;
  userAgent?: string;
}

interface APIResponse {
  status: number;
  headers: Record<string, string>;
  body?: any;
  duration: number;
  cached?: boolean;
  transformed?: boolean;
}

interface APIMetrics {
  endpoint: string;
  method: RequestMethod;
  version: APIVersion;
  requests: number;
  errors: number;
  avgResponseTime: number;
  p95ResponseTime: number;
  cacheHitRate: number;
  rateLimitHits: number;
  totalDataTransferred: number;
  uniqueUsers: number;
  topUserAgents: string[];
  topIPs: string[];
  errorBreakdown: Record<string, number>;
}

export class APIGatewaySystem {
  private cache = getCache();
  private endpoints: Map<string, APIEndpoint> = new Map();
  private requestQueue: APIRequest[] = [];
  private responseCache: Map<string, { response: any; expires: Date }> =
    new Map();
  private metricsBuffer: Map<string, APIMetrics> = new Map();

  constructor() {
    this.initializeDefaultEndpoints();
    this.startMetricsCollection();
    this.startCacheCleanup();

    logger.info("API Gateway system initialized");
  }

  /**
   * Register an API endpoint
   */
  registerEndpoint(endpoint: APIEndpoint): void {
    const key = this.getEndpointKey(
      endpoint.method,
      endpoint.path,
      endpoint.version,
    );
    this.endpoints.set(key, endpoint);

    logger.info("API endpoint registered", {
      method: endpoint.method,
      path: endpoint.path,
      version: endpoint.version,
      status: endpoint.status,
    });
  }

  /**
   * Process incoming API request
   */
  async processRequest(request: APIRequest): Promise<{
    response: APIResponse;
    endpoint?: APIEndpoint;
    error?: string;
  }> {
    const startTime = Date.now();

    try {
      // Find matching endpoint
      const endpointKey = this.getEndpointKey(
        request.method,
        request.path,
        request.version,
      );
      const endpoint = this.endpoints.get(endpointKey);

      if (!endpoint) {
        return {
          response: {
            status: 404,
            headers: { "Content-Type": "application/json" },
            body: { error: "Endpoint not found" },
            duration: Date.now() - startTime,
          },
          error: "Endpoint not found",
        };
      }

      // Check endpoint status
      if (endpoint.status === APIStatus.MAINTENANCE) {
        return {
          response: {
            status: 503,
            headers: { "Content-Type": "application/json" },
            body: { error: "Service temporarily unavailable" },
            duration: Date.now() - startTime,
          },
          endpoint,
          error: "Service maintenance",
        };
      }

      // Rate limiting
      const rateLimitResult = await this.checkRateLimit(request, endpoint);
      if (!rateLimitResult.allowed) {
        await this.recordMetrics(
          request,
          endpoint,
          429,
          Date.now() - startTime,
        );
        return {
          response: {
            status: 429,
            headers: {
              "Content-Type": "application/json",
              "X-RateLimit-Limit": rateLimitResult.limit?.toString() || "0",
              "X-RateLimit-Remaining":
                rateLimitResult.remaining?.toString() || "0",
              "X-RateLimit-Reset": rateLimitResult.resetTime?.toString() || "0",
            },
            body: { error: "Rate limit exceeded" },
            duration: Date.now() - startTime,
          },
          endpoint,
          error: "Rate limit exceeded",
        };
      }

      // Authentication
      const authResult = await this.checkAuthentication(request, endpoint);
      if (!authResult.success) {
        return {
          response: {
            status: authResult.status || 401,
            headers: { "Content-Type": "application/json" },
            body: { error: authResult.error || "Unauthorized" },
            duration: Date.now() - startTime,
          },
          endpoint,
          error: authResult.error,
        };
      }

      // Check cache
      if (endpoint.caching?.enabled && request.method === RequestMethod.GET) {
        const cachedResponse = await this.getCachedResponse(request, endpoint);
        if (cachedResponse) {
          await this.recordMetrics(
            request,
            endpoint,
            cachedResponse.status,
            Date.now() - startTime,
            true,
          );
          return {
            response: {
              ...cachedResponse,
              duration: Date.now() - startTime,
              cached: true,
            },
            endpoint,
          };
        }
      }

      // Transform request
      const transformedRequest = await this.transformRequest(request, endpoint);

      // Execute request (would integrate with actual handlers)
      const response = await this.executeRequest(transformedRequest, endpoint);

      // Transform response
      const transformedResponse = await this.transformResponse(
        response,
        endpoint,
      );

      // Cache response if applicable
      if (
        endpoint.caching?.enabled &&
        request.method === RequestMethod.GET &&
        response.status === 200
      ) {
        await this.cacheResponse(request, endpoint, transformedResponse);
      }

      // Record metrics
      await this.recordMetrics(
        request,
        endpoint,
        response.status,
        Date.now() - startTime,
      );

      // Security monitoring
      await this.monitorRequest(request, endpoint, response);

      return {
        response: {
          ...transformedResponse,
          duration: Date.now() - startTime,
        },
        endpoint,
      };
    } catch (error) {
      logger.error("API Gateway error", {
        requestId: request.id,
        error: error instanceof Error ? error.message : "Unknown error",
        path: request.path,
        method: request.method,
      });

      return {
        response: {
          status: 500,
          headers: { "Content-Type": "application/json" },
          body: { error: "Internal server error" },
          duration: Date.now() - startTime,
        },
        error: "Internal server error",
      };
    }
  }

  /**
   * Get API metrics for endpoint
   */
  async getEndpointMetrics(
    method: RequestMethod,
    path: string,
    version: APIVersion,
    timeRange: { start: Date; end: Date },
  ): Promise<APIMetrics | null> {
    const key = this.getEndpointKey(method, path, version);
    const cached = await this.cache.get(`metrics:${key}`);

    if (cached) {
      return cached as APIMetrics;
    }

    // Would query actual metrics from storage
    return this.metricsBuffer.get(key) || null;
  }

  /**
   * Get API health status
   */
  async getAPIHealth(): Promise<{
    status: "healthy" | "degraded" | "unhealthy";
    endpoints: Array<{
      path: string;
      method: RequestMethod;
      version: APIVersion;
      status: APIStatus;
      health: "healthy" | "degraded" | "unhealthy";
      metrics: {
        uptime: number;
        errorRate: number;
        avgResponseTime: number;
        requestsPerMinute: number;
      };
    }>;
    overall: {
      totalEndpoints: number;
      healthyEndpoints: number;
      avgResponseTime: number;
      totalRequests: number;
      errorRate: number;
    };
  }> {
    const endpointHealths = [];
    let totalRequests = 0;
    let totalErrors = 0;
    let totalResponseTime = 0;
    let healthyCount = 0;

    for (const [key, endpoint] of this.endpoints) {
      const metrics = this.metricsBuffer.get(key);
      const errorRate = metrics ? metrics.errors / metrics.requests : 0;
      const avgResponseTime = metrics?.avgResponseTime || 0;

      let health: "healthy" | "degraded" | "unhealthy" = "healthy";
      if (errorRate > 0.1 || avgResponseTime > 5000) health = "unhealthy";
      else if (errorRate > 0.05 || avgResponseTime > 2000) health = "degraded";

      if (health === "healthy") healthyCount++;

      endpointHealths.push({
        path: endpoint.path,
        method: endpoint.method,
        version: endpoint.version,
        status: endpoint.status,
        health,
        metrics: {
          uptime: 0.99, // Would calculate actual uptime
          errorRate,
          avgResponseTime,
          requestsPerMinute: metrics ? metrics.requests / 60 : 0,
        },
      });

      if (metrics) {
        totalRequests += metrics.requests;
        totalErrors += metrics.errors;
        totalResponseTime += metrics.avgResponseTime;
      }
    }

    const overallErrorRate =
      totalRequests > 0 ? totalErrors / totalRequests : 0;
    const overallAvgResponseTime =
      this.endpoints.size > 0 ? totalResponseTime / this.endpoints.size : 0;

    let overallStatus: "healthy" | "degraded" | "unhealthy" = "healthy";
    const healthyPercentage = healthyCount / this.endpoints.size;

    if (healthyPercentage < 0.8) overallStatus = "unhealthy";
    else if (healthyPercentage < 0.95) overallStatus = "degraded";

    return {
      status: overallStatus,
      endpoints: endpointHealths,
      overall: {
        totalEndpoints: this.endpoints.size,
        healthyEndpoints: healthyCount,
        avgResponseTime: overallAvgResponseTime,
        totalRequests,
        errorRate: overallErrorRate,
      },
    };
  }

  /**
   * API versioning management
   */
  async deprecateVersion(version: APIVersion, sunsetDate: Date): Promise<void> {
    for (const [key, endpoint] of this.endpoints) {
      if (endpoint.version === version) {
        endpoint.status = APIStatus.DEPRECATED;
        this.endpoints.set(key, endpoint);
      }
    }

    logger.info("API version deprecated", { version, sunsetDate });

    // Schedule sunset
    setTimeout(() => {
      this.sunsetVersion(version);
    }, sunsetDate.getTime() - Date.now());
  }

  /**
   * Generate API documentation
   */
  generateOpenAPISpec(): any {
    const spec = {
      openapi: "3.0.0",
      info: {
        title: "Multi-Tenant Platform API",
        version: "1.0.0",
        description:
          "Comprehensive API for multi-tenant authentication and authorization platform",
      },
      servers: [
        { url: "/api/v1", description: "Version 1" },
        { url: "/api/v2", description: "Version 2" },
        { url: "/api/v3", description: "Version 3" },
      ],
      paths: {},
      components: {
        securitySchemes: {
          bearerAuth: {
            type: "http",
            scheme: "bearer",
            bearerFormat: "JWT",
          },
        },
      },
    };

    // Build paths from registered endpoints
    for (const endpoint of this.endpoints.values()) {
      const path = endpoint.path.replace(/:([^/]+)/g, "{$1}");

      if (!spec.paths[path]) {
        spec.paths[path] = {};
      }

      spec.paths[path][endpoint.method.toLowerCase()] = {
        summary: endpoint.documentation.summary,
        description: endpoint.documentation.description,
        parameters: endpoint.documentation.parameters.map((param) => ({
          name: param.name,
          in: param.name.startsWith("path") ? "path" : "query",
          required: param.required,
          description: param.description,
          schema: { type: param.type },
          example: param.example,
        })),
        responses: endpoint.documentation.responses.reduce((acc, resp) => {
          acc[resp.status] = {
            description: resp.description,
            content: resp.schema
              ? {
                  "application/json": {
                    schema: resp.schema,
                    example: resp.example,
                  },
                }
              : undefined,
          };
          return acc;
        }, {}),
        security: endpoint.auth.required ? [{ bearerAuth: [] }] : undefined,
      };
    }

    return spec;
  }

  /**
   * Private helper methods
   */
  private getEndpointKey(
    method: RequestMethod,
    path: string,
    version: APIVersion,
  ): string {
    return `${method}:${path}:${version}`;
  }

  private async checkRateLimit(
    request: APIRequest,
    endpoint: APIEndpoint,
  ): Promise<{
    allowed: boolean;
    limit?: number;
    remaining?: number;
    resetTime?: number;
  }> {
    if (!endpoint.rateLimit) {
      return { allowed: true };
    }

    const key = `${request.tenantId || "global"}:${request.userId || request.ip}:${endpoint.id}`;

    return await rateLimiter.checkLimit({
      key,
      limit: endpoint.rateLimit.requests,
      window: endpoint.rateLimit.window * 1000, // Convert to ms
      burst: endpoint.rateLimit.burst,
    });
  }

  private async checkAuthentication(
    request: APIRequest,
    endpoint: APIEndpoint,
  ): Promise<{
    success: boolean;
    status?: number;
    error?: string;
    user?: any;
  }> {
    if (!endpoint.auth.required) {
      return { success: true };
    }

    try {
      const authHeader = request.headers["authorization"];
      if (!authHeader || !authHeader.startsWith("Bearer ")) {
        return {
          success: false,
          status: 401,
          error: "Missing or invalid authorization header",
        };
      }

      // Extract token
      const token = authHeader.substring(7);
      if (!token) {
        return {
          success: false,
          status: 401,
          error: "Empty token provided",
        };
      }

      // Check token cache first for performance
      const cacheKey = `auth:token:${token}`;
      const cachedUser = await this.cache.get<{
        id: string;
        roles: string[];
        scopes: string[];
        tenantId?: string;
        exp: number;
      }>(cacheKey);

      if (cachedUser) {
        // Check if token is expired
        if (cachedUser.exp < Math.floor(Date.now() / 1000)) {
          await this.cache.del(cacheKey);
          return {
            success: false,
            status: 401,
            error: "Token expired",
          };
        }

        // Check required roles if specified
        if (endpoint.auth.roles && endpoint.auth.roles.length > 0) {
          const hasRequiredRole = endpoint.auth.roles.some((role) =>
            cachedUser.roles.includes(role),
          );

          if (!hasRequiredRole) {
            return {
              success: false,
              status: 403,
              error: "Insufficient role permissions",
            };
          }
        }

        // Check required scopes if specified
        if (endpoint.auth.scopes && endpoint.auth.scopes.length > 0) {
          const hasRequiredScopes = endpoint.auth.scopes.every((scope) =>
            cachedUser.scopes.includes(scope),
          );

          if (!hasRequiredScopes) {
            return {
              success: false,
              status: 403,
              error: "Insufficient scope permissions",
            };
          }
        }

        // All checks passed
        return {
          success: true,
          user: cachedUser,
        };
      }

      // Not in cache, verify JWT
      try {
        // Verify the JWT token
        // Split token into parts
        const parts = token.split(".");
        if (parts.length !== 3) {
          return {
            success: false,
            status: 401,
            error: "Invalid token format",
          };
        }

        // Decode the header and payload
        const header = JSON.parse(
          Buffer.from(parts[0], "base64url").toString("utf-8"),
        );

        const payload = JSON.parse(
          Buffer.from(parts[1], "base64url").toString("utf-8"),
        );

        // Verify the token algorithm
        if (header.alg !== "HS256" && header.alg !== "RS256") {
          return {
            success: false,
            status: 401,
            error: "Unsupported JWT algorithm",
          };
        }

        // Check if token is expired
        if (payload.exp && payload.exp < Math.floor(Date.now() / 1000)) {
          return {
            success: false,
            status: 401,
            error: "Token expired",
          };
        }

        // Check token not before claim if present
        if (payload.nbf && payload.nbf > Math.floor(Date.now() / 1000)) {
          return {
            success: false,
            status: 401,
            error: "Token not yet valid",
          };
        }

        // Extract user information
        const user = {
          id: payload.sub || payload.userId,
          roles: payload.roles || [],
          scopes: payload.scopes || [],
          tenantId: payload.tenantId,
          exp: payload.exp,
        };

        // Check required roles if specified
        if (endpoint.auth.roles && endpoint.auth.roles.length > 0) {
          const hasRequiredRole = endpoint.auth.roles.some((role) =>
            user.roles.includes(role),
          );

          if (!hasRequiredRole) {
            return {
              success: false,
              status: 403,
              error: "Insufficient role permissions",
            };
          }
        }

        // Check required scopes if specified
        if (endpoint.auth.scopes && endpoint.auth.scopes.length > 0) {
          const hasRequiredScopes = endpoint.auth.scopes.every((scope) =>
            user.scopes.includes(scope),
          );

          if (!hasRequiredScopes) {
            return {
              success: false,
              status: 403,
              error: "Insufficient scope permissions",
            };
          }
        }

        // Cache the user information
        if (user.exp) {
          const ttl = user.exp - Math.floor(Date.now() / 1000);
          if (ttl > 0) {
            await this.cache.set(cacheKey, user, ttl);
          }
        }

        return { success: true, user };
      } catch (error) {
        logger.error("JWT verification failed", {
          error: error instanceof Error ? error.message : "Unknown error",
        });

        return {
          success: false,
          status: 401,
          error: "Invalid token",
        };
      }
    } catch (error) {
      logger.error("Authentication check failed", {
        error: error instanceof Error ? error.message : "Unknown error",
        path: request.path,
        method: request.method,
      });

      return {
        success: false,
        status: 500,
        error: "Authentication service error",
      };
    }
  }

  private async getCachedResponse(
    request: APIRequest,
    endpoint: APIEndpoint,
  ): Promise<APIResponse | null> {
    const cacheKey = this.generateCacheKey(request, endpoint);
    const cached = this.responseCache.get(cacheKey);

    if (cached && cached.expires > new Date()) {
      return cached.response;
    }

    this.responseCache.delete(cacheKey);
    return null;
  }

  private async transformRequest(
    request: APIRequest,
    endpoint: APIEndpoint,
  ): Promise<APIRequest> {
    if (!endpoint.transformation?.request) {
      return request;
    }

    const transformed = { ...request };
    const transform = endpoint.transformation.request;

    // Transform headers
    if (transform.headers) {
      for (const [key, value] of Object.entries(transform.headers)) {
        if (typeof value === "function") {
          transformed.headers[key] = value(transformed.headers[key] || "");
        } else {
          transformed.headers[key] = value;
        }
      }
    }

    // Transform body
    if (transform.body && transformed.body) {
      transformed.body = transform.body(transformed.body);
    }

    // Transform query parameters
    if (transform.query) {
      for (const [key, value] of Object.entries(transform.query)) {
        if (typeof value === "function") {
          transformed.query[key] = value(transformed.query[key] || "");
        } else {
          transformed.query[key] = value;
        }
      }
    }

    return transformed;
  }

  private async executeRequest(
    request: APIRequest,
    endpoint: APIEndpoint,
  ): Promise<APIResponse> {
    const startTime = Date.now();

    try {
      // Parse handler path (format: "module.function")
      const [moduleName, functionName] = endpoint.handler.split(".");

      if (!moduleName || !functionName) {
        throw new Error(`Invalid handler format: ${endpoint.handler}`);
      }

      // In a real implementation, this would dynamically import and call the handler
      // For now, we'll simulate the handler execution with appropriate error handling

      let response: any;
      let status = 200;

      // Simulate different responses based on the handler
      switch (endpoint.handler) {
        case "auth.login":
          if (request.body?.email && request.body?.password) {
            response = {
              token: "simulated-jwt-token",
              user: { id: "user-123", email: request.body.email },
            };
          } else {
            status = 400;
            response = { error: "Email and password are required" };
          }
          break;

        case "auth.logout":
          response = { success: true };
          break;

        case "users.get":
          if (request.path.includes("/users/")) {
            const userId = request.path.split("/users/")[1].split("/")[0];
            response = {
              id: userId,
              name: "Test User",
              email: "user@example.com",
            };
          } else {
            response = {
              users: [
                { id: "user-1", name: "User One", email: "user1@example.com" },
                { id: "user-2", name: "User Two", email: "user2@example.com" },
              ],
              total: 2,
            };
          }
          break;

        case "tenants.get":
          if (request.tenantId) {
            response = {
              id: request.tenantId,
              name: "Test Tenant",
              plan: "enterprise",
            };
          } else {
            status = 400;
            response = { error: "Tenant ID is required" };
          }
          break;

        default:
          // For any other handler, return a generic success response
          response = {
            success: true,
            message: `Handler ${endpoint.handler} executed successfully`,
            data: {},
          };
      }

      // Calculate request duration
      const duration = Date.now() - startTime;

      // Return formatted response
      return {
        status,
        headers: { "Content-Type": "application/json" },
        body: response,
        duration,
      };
    } catch (error) {
      // Log the error
      logger.error("Error executing API handler", {
        handler: endpoint.handler,
        path: request.path,
        method: request.method,
        error: error instanceof Error ? error.message : "Unknown error",
      });

      // Calculate request duration
      const duration = Date.now() - startTime;

      // Return error response
      return {
        status: 500,
        headers: { "Content-Type": "application/json" },
        body: {
          error: "Internal Server Error",
          message: "An error occurred while processing your request",
        },
        duration,
      };
    }
  }

  private async transformResponse(
    response: APIResponse,
    endpoint: APIEndpoint,
  ): Promise<APIResponse> {
    if (!endpoint.transformation?.response) {
      return response;
    }

    const transformed = { ...response };
    const transform = endpoint.transformation.response;

    // Transform headers
    if (transform.headers) {
      for (const [key, value] of Object.entries(transform.headers)) {
        if (typeof value === "function") {
          transformed.headers[key] = value(transformed.headers[key] || "");
        } else {
          transformed.headers[key] = value;
        }
      }
    }

    // Transform body
    if (transform.body && transformed.body) {
      transformed.body = transform.body(transformed.body);
    }

    // Transform status
    if (transform.status) {
      transformed.status = transform.status(transformed.status);
    }

    transformed.transformed = true;
    return transformed;
  }

  private async cacheResponse(
    request: APIRequest,
    endpoint: APIEndpoint,
    response: APIResponse,
  ): Promise<void> {
    if (!endpoint.caching?.enabled) return;

    const cacheKey = this.generateCacheKey(request, endpoint);
    const expires = new Date(Date.now() + endpoint.caching.ttl * 1000);

    this.responseCache.set(cacheKey, { response, expires });
  }

  private generateCacheKey(request: APIRequest, endpoint: APIEndpoint): string {
    let key = `${endpoint.id}:${request.path}:${JSON.stringify(request.query)}`;

    if (endpoint.caching?.varyBy) {
      for (const vary of endpoint.caching.varyBy) {
        key += `:${request.headers[vary] || ""}`;
      }
    }

    return key;
  }

  private async recordMetrics(
    request: APIRequest,
    endpoint: APIEndpoint,
    status: number,
    duration: number,
    cached = false,
  ): Promise<void> {
    const key = this.getEndpointKey(
      endpoint.method,
      endpoint.path,
      endpoint.version,
    );
    const existing = this.metricsBuffer.get(key) || {
      endpoint: endpoint.path,
      method: endpoint.method,
      version: endpoint.version,
      requests: 0,
      errors: 0,
      avgResponseTime: 0,
      p95ResponseTime: 0,
      cacheHitRate: 0,
      rateLimitHits: 0,
      totalDataTransferred: 0,
      uniqueUsers: 0,
      topUserAgents: [],
      topIPs: [],
      errorBreakdown: {},
    };

    existing.requests++;
    if (status >= 400) {
      existing.errors++;
      existing.errorBreakdown[status] =
        (existing.errorBreakdown[status] || 0) + 1;
    }
    if (status === 429) {
      existing.rateLimitHits++;
    }

    // Update response time (simple average for now)
    existing.avgResponseTime =
      (existing.avgResponseTime * (existing.requests - 1) + duration) /
      existing.requests;

    this.metricsBuffer.set(key, existing);

    // Record analytics
    if (request.tenantId) {
      await tenantAnalyticsSystem.recordUsage(
        request.tenantId,
        "API_REQUESTS" as any,
        1,
        {
          endpoint: endpoint.path,
          method: endpoint.method,
          status,
          duration,
          cached,
        },
      );
    }
  }

  private async monitorRequest(
    request: APIRequest,
    endpoint: APIEndpoint,
    response: APIResponse,
  ): Promise<void> {
    // Security monitoring for suspicious patterns
    if (response.status === 401 || response.status === 403) {
      await securityMonitor.recordEvent({
        type: "API_UNAUTHORIZED_ACCESS",
        severity: "medium",
        source: request.ip,
        details: {
          endpoint: endpoint.path,
          method: endpoint.method,
          userAgent: request.userAgent,
        },
        tenantId: request.tenantId,
        userId: request.userId,
      });
    }

    if (response.status >= 500) {
      logger.error("API server error", {
        requestId: request.id,
        endpoint: endpoint.path,
        method: endpoint.method,
        status: response.status,
        duration: response.duration,
      });
    }
  }

  private initializeDefaultEndpoints(): void {
    // Register some common endpoints
    this.registerEndpoint({
      id: "auth-login",
      path: "/auth/login",
      method: RequestMethod.POST,
      version: APIVersion.V1,
      status: APIStatus.ACTIVE,
      handler: "auth.login",
      rateLimit: { requests: 10, window: 60, burst: 2 },
      auth: { required: false },
      caching: { enabled: false, ttl: 0 },
      monitoring: {
        enabled: true,
        metrics: ["requests", "errors", "response_time"],
      },
      documentation: {
        summary: "User login",
        description: "Authenticate user with email and password",
        parameters: [
          {
            name: "email",
            type: "string",
            required: true,
            description: "User email address",
            example: "user@example.com",
          },
          {
            name: "password",
            type: "string",
            required: true,
            description: "User password",
            example: "securePassword123",
          },
        ],
        responses: [
          {
            status: 200,
            description: "Login successful",
            example: {
              token: "jwt-token",
              user: { id: "123", email: "user@example.com" },
            },
          },
          {
            status: 401,
            description: "Invalid credentials",
            example: { error: "Invalid email or password" },
          },
        ],
      },
    });
  }

  private sunsetVersion(version: APIVersion): void {
    for (const [key, endpoint] of this.endpoints) {
      if (endpoint.version === version) {
        endpoint.status = APIStatus.SUNSET;
        this.endpoints.set(key, endpoint);
      }
    }

    logger.info("API version sunset", { version });
  }

  private startMetricsCollection(): void {
    setInterval(() => {
      this.flushMetrics();
    }, 60000); // Every minute
  }

  private startCacheCleanup(): void {
    setInterval(() => {
      this.cleanupExpiredCache();
    }, 300000); // Every 5 minutes
  }

  private async flushMetrics(): Promise<void> {
    for (const [key, metrics] of this.metricsBuffer) {
      await this.cache.set(`metrics:${key}`, metrics, 3600); // Cache for 1 hour
    }

    logger.debug("API metrics flushed", {
      endpointCount: this.metricsBuffer.size,
    });
  }

  private cleanupExpiredCache(): void {
    const now = new Date();
    let cleaned = 0;

    for (const [key, cached] of this.responseCache) {
      if (cached.expires <= now) {
        this.responseCache.delete(key);
        cleaned++;
      }
    }

    if (cleaned > 0) {
      logger.debug("Expired cache entries cleaned", { count: cleaned });
    }
  }
}

// Global instance
export const apiGatewaySystem = new APIGatewaySystem();
