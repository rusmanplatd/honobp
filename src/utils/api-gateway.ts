/**
 * Enterprise API Gateway
 *
 * Advanced routing, authentication, rate limiting, tenant isolation,
 * API versioning, and comprehensive API management for multi-tenant systems.
 */

import { logger } from "./observability";
import { getCache } from "./cache";
import { rateLimiter } from "./rate-limiter";
import { securityMonitor } from "./security-monitor";
import { systemOrchestrator } from "./system-orchestrator";

export enum RouteType {
  REST = "rest",
  GRAPHQL = "graphql",
  WEBSOCKET = "websocket",
  GRPC = "grpc",
}

export enum AuthStrategy {
  JWT = "jwt",
  API_KEY = "api_key",
  OAUTH2 = "oauth2",
  BASIC = "basic",
  CUSTOM = "custom",
}

export enum LoadBalanceStrategy {
  ROUND_ROBIN = "round_robin",
  LEAST_CONNECTIONS = "least_connections",
  WEIGHTED = "weighted",
  IP_HASH = "ip_hash",
  TENANT_AFFINITY = "tenant_affinity",
}

interface ApiRoute {
  id: string;
  path: string;
  method: string;
  type: RouteType;
  version: string;
  tenantId?: string;
  upstream: {
    servers: UpstreamServer[];
    loadBalancer: LoadBalanceStrategy;
    healthCheck: HealthCheckConfig;
    timeout: number;
    retries: number;
  };
  authentication: {
    required: boolean;
    strategy: AuthStrategy;
    scopes?: string[];
    permissions?: string[];
  };
  rateLimit: {
    enabled: boolean;
    requests: number;
    window: number; // seconds
    burst?: number;
  };
  transformation: {
    request?: TransformationRule[];
    response?: TransformationRule[];
  };
  caching: {
    enabled: boolean;
    ttl: number;
    varyBy: string[];
  };
  monitoring: {
    metrics: boolean;
    logging: boolean;
    alerts: AlertRule[];
  };
  active: boolean;
  createdAt: Date;
  updatedAt: Date;
}

interface UpstreamServer {
  id: string;
  url: string;
  weight: number;
  healthy: boolean;
  lastHealthCheck: Date;
  responseTime: number;
  errorRate: number;
  activeConnections: number;
}

interface HealthCheckConfig {
  enabled: boolean;
  path: string;
  interval: number; // seconds
  timeout: number; // seconds
  healthyThreshold: number;
  unhealthyThreshold: number;
  expectedStatus: number[];
}

interface TransformationRule {
  type: "header" | "body" | "query" | "path";
  action: "add" | "remove" | "replace" | "rename";
  source: string;
  target: string;
  value?: string;
  condition?: string;
}

interface AlertRule {
  metric: string;
  operator: ">" | "<" | "=" | ">=" | "<=";
  threshold: number;
  window: number; // seconds
  severity: "low" | "medium" | "high" | "critical";
  recipients: string[];
}

interface ApiKey {
  id: string;
  key: string;
  tenantId: string;
  name: string;
  permissions: string[];
  rateLimit: {
    requests: number;
    window: number;
  };
  active: boolean;
  expiresAt?: Date;
  lastUsed?: Date;
  usage: {
    requests: number;
    errors: number;
    bandwidth: number;
  };
  createdAt: Date;
}

interface RequestContext {
  id: string;
  method: string;
  path: string;
  headers: Record<string, string>;
  query: Record<string, string>;
  body: any;
  clientIp: string;
  userAgent: string;
  tenantId?: string;
  userId?: string;
  apiKey?: string;
  route?: ApiRoute;
  upstream?: UpstreamServer;
  startTime: number;
  metrics: {
    requestSize: number;
    responseSize: number;
    duration: number;
    statusCode: number;
  };
}

interface GatewayMetrics {
  requests: {
    total: number;
    perSecond: number;
    byStatus: Record<number, number>;
    byTenant: Record<string, number>;
    byRoute: Record<string, number>;
  };
  latency: {
    p50: number;
    p95: number;
    p99: number;
    average: number;
  };
  errors: {
    total: number;
    rate: number;
    byType: Record<string, number>;
  };
  upstream: {
    healthy: number;
    unhealthy: number;
    responseTime: number;
  };
  cache: {
    hits: number;
    misses: number;
    hitRate: number;
  };
}

export class ApiGateway {
  private cache = getCache();
  private routes: Map<string, ApiRoute> = new Map();
  private apiKeys: Map<string, ApiKey> = new Map();
  private activeRequests: Map<string, RequestContext> = new Map();
  private metrics: GatewayMetrics;
  private healthCheckInterval: NodeJS.Timeout | null = null;
  private roundRobinIndex: Map<string, number> | null = null;

  constructor() {
    this.metrics = {
      requests: {
        total: 0,
        perSecond: 0,
        byStatus: {},
        byTenant: {},
        byRoute: {},
      },
      latency: { p50: 0, p95: 0, p99: 0, average: 0 },
      errors: { total: 0, rate: 0, byType: {} },
      upstream: { healthy: 0, unhealthy: 0, responseTime: 0 },
      cache: { hits: 0, misses: 0, hitRate: 0 },
    };

    this.initializeDefaultRoutes();
    this.startHealthChecking();
    this.startMetricsCollection();

    logger.info("API Gateway initialized");
  }

  /**
   * Process incoming request
   */
  async processRequest(request: {
    method: string;
    path: string;
    headers: Record<string, string>;
    query: Record<string, string>;
    body: any;
    clientIp: string;
    userAgent: string;
  }): Promise<{
    statusCode: number;
    headers: Record<string, string>;
    body: any;
    requestId: string;
  }> {
    const requestId = `req_${Date.now()}_${Math.random().toString(36).substr(2, 9)}`;
    const startTime = Date.now();

    const context: RequestContext = {
      id: requestId,
      method: request.method,
      path: request.path,
      headers: request.headers,
      query: request.query,
      body: request.body,
      clientIp: request.clientIp,
      userAgent: request.userAgent,
      startTime,
      metrics: {
        requestSize: JSON.stringify(request.body || {}).length,
        responseSize: 0,
        duration: 0,
        statusCode: 200,
      },
    };

    this.activeRequests.set(requestId, context);

    try {
      // 1. Route matching
      const route = await this.matchRoute(context);
      if (!route) {
        return this.createErrorResponse(404, "Route not found", requestId);
      }
      context.route = route;

      // 2. Authentication
      const authResult = await this.authenticateRequest(context, route);
      if (!authResult.success) {
        return this.createErrorResponse(
          401,
          authResult.error || "Authentication failed",
          requestId,
        );
      }

      // 3. Authorization
      const authzResult = await this.authorizeRequest(context, route);
      if (!authzResult.success) {
        return this.createErrorResponse(
          403,
          authzResult.error || "Access denied",
          requestId,
        );
      }

      // 4. Rate limiting
      const rateLimitResult = await this.checkRateLimit(context, route);
      if (!rateLimitResult.success) {
        return this.createErrorResponse(429, "Rate limit exceeded", requestId, {
          "X-RateLimit-Limit": route.rateLimit.requests.toString(),
          "X-RateLimit-Remaining": "0",
          "X-RateLimit-Reset": Date.now().toString(),
        });
      }

      // 5. Request transformation
      await this.transformRequest(context, route);

      // 6. Caching check
      const cacheResult = await this.checkCache(context, route);
      if (cacheResult.hit) {
        return this.createSuccessResponse(cacheResult.data, requestId, {
          "X-Cache": "HIT",
        });
      }

      // 7. Load balancing
      const upstream = await this.selectUpstream(context, route);
      if (!upstream) {
        return this.createErrorResponse(
          503,
          "No healthy upstream servers",
          requestId,
        );
      }
      context.upstream = upstream;

      // 8. Proxy request
      const response = await this.proxyRequest(context, route, upstream);

      // 9. Response transformation
      const transformedResponse = await this.transformResponse(response, route);

      // 10. Cache response
      await this.cacheResponse(context, route, transformedResponse);

      // 11. Update metrics
      await this.updateMetrics(context, transformedResponse);

      return transformedResponse;
    } catch (error) {
      logger.error("Request processing failed", {
        requestId,
        error: error instanceof Error ? error.message : "Unknown error",
        path: request.path,
        method: request.method,
      });

      return this.createErrorResponse(500, "Internal server error", requestId);
    } finally {
      context.metrics.duration = Date.now() - startTime;
      this.activeRequests.delete(requestId);
    }
  }

  /**
   * Create API route
   */
  async createRoute(
    route: Omit<ApiRoute, "id" | "createdAt" | "updatedAt">,
  ): Promise<string> {
    const routeId = `route_${Date.now()}_${Math.random().toString(36).substr(2, 9)}`;

    const apiRoute: ApiRoute = {
      ...route,
      id: routeId,
      createdAt: new Date(),
      updatedAt: new Date(),
    };

    this.routes.set(routeId, apiRoute);
    await this.cache.set(`api_route:${routeId}`, apiRoute, 3600);

    logger.info("API route created", {
      routeId,
      path: route.path,
      method: route.method,
      version: route.version,
    });

    return routeId;
  }

  /**
   * Create API key
   */
  async createApiKey(request: {
    tenantId: string;
    name: string;
    permissions: string[];
    rateLimit: { requests: number; window: number };
    expiresAt?: Date;
  }): Promise<{
    keyId: string;
    key: string;
  }> {
    const keyId = `key_${Date.now()}_${Math.random().toString(36).substr(2, 9)}`;
    const key = `gw_${Buffer.from(`${keyId}_${Date.now()}`).toString("base64")}`;

    const apiKey: ApiKey = {
      id: keyId,
      key,
      tenantId: request.tenantId,
      name: request.name,
      permissions: request.permissions,
      rateLimit: request.rateLimit,
      active: true,
      expiresAt: request.expiresAt,
      usage: {
        requests: 0,
        errors: 0,
        bandwidth: 0,
      },
      createdAt: new Date(),
    };

    this.apiKeys.set(key, apiKey);
    await this.cache.set(`api_key:${key}`, apiKey, 86400);

    logger.info("API key created", {
      keyId,
      tenantId: request.tenantId,
      name: request.name,
    });

    return { keyId, key };
  }

  /**
   * Get gateway metrics
   */
  async getMetrics(): Promise<GatewayMetrics> {
    return this.metrics;
  }

  /**
   * Get route analytics
   */
  async getRouteAnalytics(
    routeId: string,
    timeRange: { start: Date; end: Date },
  ): Promise<{
    requests: Array<{ timestamp: Date; count: number }>;
    latency: Array<{ timestamp: Date; p95: number }>;
    errors: Array<{ timestamp: Date; count: number }>;
    topErrors: Array<{ error: string; count: number }>;
    upstreamHealth: Array<{
      server: string;
      healthy: boolean;
      responseTime: number;
    }>;
  }> {
    // Mock analytics data - would integrate with actual metrics system
    return {
      requests: this.generateTimeSeriesData(timeRange, "requests"),
      latency: this.generateTimeSeriesData(timeRange, "latency"),
      errors: this.generateTimeSeriesData(timeRange, "errors"),
      topErrors: [
        { error: "500 Internal Server Error", count: 15 },
        { error: "404 Not Found", count: 8 },
        { error: "429 Rate Limited", count: 5 },
      ],
      upstreamHealth: [
        { server: "server-1", healthy: true, responseTime: 45 },
        { server: "server-2", healthy: true, responseTime: 52 },
        { server: "server-3", healthy: false, responseTime: 0 },
      ],
    };
  }

  /**
   * Private helper methods
   */
  private async matchRoute(context: RequestContext): Promise<ApiRoute | null> {
    // Find matching route based on path, method, and tenant
    for (const route of this.routes.values()) {
      if (!route.active) continue;

      const pathMatch = this.matchPath(route.path, context.path);
      const methodMatch =
        route.method === "*" ||
        route.method.toUpperCase() === context.method.toUpperCase();

      if (pathMatch && methodMatch) {
        // Check tenant isolation
        if (
          route.tenantId &&
          context.tenantId &&
          route.tenantId !== context.tenantId
        ) {
          continue;
        }

        return route;
      }
    }

    return null;
  }

  private matchPath(routePath: string, requestPath: string): boolean {
    // Simple path matching - would implement more sophisticated matching
    const routeSegments = routePath.split("/");
    const requestSegments = requestPath.split("/");

    if (routeSegments.length !== requestSegments.length) {
      return false;
    }

    for (let i = 0; i < routeSegments.length; i++) {
      const routeSegment = routeSegments[i];
      const requestSegment = requestSegments[i];

      if (routeSegment.startsWith(":")) {
        // Parameter segment - matches anything
        continue;
      }

      if (routeSegment !== requestSegment) {
        return false;
      }
    }

    return true;
  }

  private async authenticateRequest(
    context: RequestContext,
    route: ApiRoute,
  ): Promise<{
    success: boolean;
    error?: string;
  }> {
    if (!route.authentication.required) {
      return { success: true };
    }

    switch (route.authentication.strategy) {
      case AuthStrategy.API_KEY:
        return await this.authenticateApiKey(context);
      case AuthStrategy.JWT:
        return await this.authenticateJWT(context);
      case AuthStrategy.OAUTH2:
        return await this.authenticateOAuth2(context);
      default:
        return { success: false, error: "Unsupported authentication strategy" };
    }
  }

  private async authenticateApiKey(context: RequestContext): Promise<{
    success: boolean;
    error?: string;
  }> {
    const apiKey = context.headers["x-api-key"] || context.query["api_key"];
    if (!apiKey) {
      return { success: false, error: "API key required" };
    }

    const keyData = this.apiKeys.get(apiKey);
    if (!keyData || !keyData.active) {
      return { success: false, error: "Invalid API key" };
    }

    if (keyData.expiresAt && keyData.expiresAt < new Date()) {
      return { success: false, error: "API key expired" };
    }

    context.apiKey = apiKey;
    context.tenantId = keyData.tenantId;

    // Update usage
    keyData.lastUsed = new Date();
    keyData.usage.requests++;

    return { success: true };
  }

  private async authenticateJWT(context: RequestContext): Promise<{
    success: boolean;
    error?: string;
  }> {
    const authHeader = context.headers["authorization"];
    if (!authHeader || !authHeader.startsWith("Bearer ")) {
      return { success: false, error: "JWT token required" };
    }

    // Mock JWT validation - would implement actual JWT verification
    const token = authHeader.substring(7);
    if (token.length < 10) {
      return { success: false, error: "Invalid JWT token" };
    }

    // Extract tenant and user from token (mock)
    context.tenantId = "tenant_from_jwt";
    context.userId = "user_from_jwt";

    return { success: true };
  }

  private async authenticateOAuth2(context: RequestContext): Promise<{
    success: boolean;
    error?: string;
  }> {
    // Mock OAuth2 validation
    return { success: true };
  }

  private async authorizeRequest(
    context: RequestContext,
    route: ApiRoute,
  ): Promise<{
    success: boolean;
    error?: string;
  }> {
    if (!route.authentication.permissions?.length) {
      return { success: true };
    }

    // Mock authorization - would integrate with permission system
    return { success: Math.random() > 0.1 }; // 90% success rate
  }

  private async checkRateLimit(
    context: RequestContext,
    route: ApiRoute,
  ): Promise<{
    success: boolean;
    error?: string;
  }> {
    if (!route.rateLimit.enabled) {
      return { success: true };
    }

    const key = context.apiKey || context.clientIp;
    const result = await rateLimiter.checkLimit({
      key,
      limit: route.rateLimit.requests,
      window: route.rateLimit.window,
      burst: route.rateLimit.burst,
    });

    return { success: result.allowed };
  }

  private async transformRequest(
    context: RequestContext,
    route: ApiRoute,
  ): Promise<void> {
    if (!route.transformation.request?.length) return;

    for (const rule of route.transformation.request) {
      await this.applyTransformationRule(context, rule, "request");
    }
  }

  private async transformResponse(
    response: any,
    route: ApiRoute,
  ): Promise<any> {
    if (!route.transformation.response?.length) return response;

    const transformedResponse = { ...response };

    for (const rule of route.transformation.response) {
      await this.applyTransformationRule(transformedResponse, rule, "response");
    }

    return transformedResponse;
  }

  private async applyTransformationRule(
    target: any,
    rule: TransformationRule,
    direction: "request" | "response",
  ): Promise<void> {
    // Mock transformation - would implement actual transformation logic
    logger.debug("Applying transformation rule", {
      type: rule.type,
      action: rule.action,
      direction,
    });
  }

  private async checkCache(
    context: RequestContext,
    route: ApiRoute,
  ): Promise<{
    hit: boolean;
    data?: any;
  }> {
    if (!route.caching.enabled) {
      return { hit: false };
    }

    const cacheKey = this.generateCacheKey(context, route);
    const cached = await this.cache.get(cacheKey);

    if (cached) {
      this.metrics.cache.hits++;
      return { hit: true, data: cached };
    }

    this.metrics.cache.misses++;
    return { hit: false };
  }

  private generateCacheKey(context: RequestContext, route: ApiRoute): string {
    const keyParts = [route.id, context.method, context.path];

    for (const varyBy of route.caching.varyBy) {
      switch (varyBy) {
        case "tenant":
          keyParts.push(context.tenantId || "anonymous");
          break;
        case "user":
          keyParts.push(context.userId || "anonymous");
          break;
        default:
          keyParts.push(context.headers[varyBy] || "");
      }
    }

    return `gateway_cache:${keyParts.join(":")}`;
  }

  private async selectUpstream(
    context: RequestContext,
    route: ApiRoute,
  ): Promise<UpstreamServer | null> {
    const healthyServers = route.upstream.servers.filter((s) => s.healthy);
    if (healthyServers.length === 0) {
      return null;
    }

    switch (route.upstream.loadBalancer) {
      case LoadBalanceStrategy.ROUND_ROBIN:
        return this.selectRoundRobin(healthyServers);
      case LoadBalanceStrategy.LEAST_CONNECTIONS:
        return this.selectLeastConnections(healthyServers);
      case LoadBalanceStrategy.WEIGHTED:
        return this.selectWeighted(healthyServers);
      case LoadBalanceStrategy.TENANT_AFFINITY:
        return this.selectTenantAffinity(healthyServers, context.tenantId);
      default:
        return healthyServers[0];
    }
  }

  private selectRoundRobin(servers: UpstreamServer[]): UpstreamServer {
    if (!servers.length) {
      throw new Error("No servers available for round robin selection");
    }

    // Get the current round robin index from a class property or create it
    if (!this.roundRobinIndex) {
      this.roundRobinIndex = new Map<string, number>();
    }

    // Create a unique key for this server group
    const serverGroupKey = servers
      .map((s) => s.id)
      .sort()
      .join("|");

    // Get the current index for this server group, or initialize to 0
    let currentIndex = this.roundRobinIndex.get(serverGroupKey) || 0;

    // Select the server at the current index
    const selectedServer = servers[currentIndex];

    // Increment the index for next time, wrapping around if necessary
    currentIndex = (currentIndex + 1) % servers.length;

    // Update the index for this server group
    this.roundRobinIndex.set(serverGroupKey, currentIndex);

    return selectedServer;
  }

  private selectLeastConnections(servers: UpstreamServer[]): UpstreamServer {
    return servers.reduce((prev, curr) =>
      curr.activeConnections < prev.activeConnections ? curr : prev,
    );
  }

  private selectWeighted(servers: UpstreamServer[]): UpstreamServer {
    const totalWeight = servers.reduce((sum, s) => sum + s.weight, 0);
    let random = Math.random() * totalWeight;

    for (const server of servers) {
      random -= server.weight;
      if (random <= 0) {
        return server;
      }
    }

    return servers[0];
  }

  private selectTenantAffinity(
    servers: UpstreamServer[],
    tenantId?: string,
  ): UpstreamServer {
    if (!tenantId) {
      return this.selectRoundRobin(servers);
    }

    // Hash tenant ID to server
    const hash = tenantId.split("").reduce((a, b) => {
      a = (a << 5) - a + b.charCodeAt(0);
      return a & a;
    }, 0);

    return servers[Math.abs(hash) % servers.length];
  }

  private async proxyRequest(
    context: RequestContext,
    route: ApiRoute,
    upstream: UpstreamServer,
  ): Promise<any> {
    try {
      const startTime = Date.now();

      // Build the target URL
      const url = new URL(upstream.url);

      // Add path from the request, adjusting for any base path in the upstream URL
      const requestPath = context.path;
      const upstreamPath = url.pathname === "/" ? "" : url.pathname;

      // If the upstream has a specific path, replace the request path
      // Otherwise, append the request path to the upstream path
      url.pathname = upstreamPath + requestPath;

      // Add query parameters
      for (const [key, value] of Object.entries(context.query)) {
        url.searchParams.append(key, value);
      }

      // Prepare headers
      const headers: Record<string, string> = {
        ...context.headers,
        "X-Forwarded-For": context.clientIp,
        "X-Request-ID": context.id,
      };

      // Remove any hop-by-hop headers
      const hopByHopHeaders = [
        "connection",
        "keep-alive",
        "proxy-authenticate",
        "proxy-authorization",
        "te",
        "trailer",
        "transfer-encoding",
        "upgrade",
      ];

      for (const header of hopByHopHeaders) {
        delete headers[header];
      }

      // Prepare the fetch options
      const options: RequestInit = {
        method: context.method,
        headers,
        redirect: "follow",
      };

      // Add body for non-GET requests
      if (
        context.method !== "GET" &&
        context.method !== "HEAD" &&
        context.body
      ) {
        if (typeof context.body === "object") {
          options.body = JSON.stringify(context.body);
          if (!headers["content-type"]) {
            headers["content-type"] = "application/json";
          }
        } else {
          options.body = context.body;
        }
      }

      // Set timeout
      const controller = new AbortController();
      const timeout = setTimeout(
        () => controller.abort(),
        route.upstream.timeout,
      );
      options.signal = controller.signal;

      // Track active connections
      upstream.activeConnections++;

      try {
        // Make the request
        const response = await fetch(url.toString(), options);

        // Parse response
        let body;
        const contentType = response.headers.get("content-type");

        if (contentType && contentType.includes("application/json")) {
          body = await response.json();
        } else {
          body = await response.text();
        }

        // Calculate metrics
        const duration = Date.now() - startTime;

        // Update upstream metrics
        upstream.responseTime = duration;
        if (response.status >= 500) {
          upstream.errorRate = upstream.errorRate * 0.9 + 0.1; // Weighted error rate
        } else {
          upstream.errorRate = upstream.errorRate * 0.9; // Reduce error rate on success
        }

        // Create response object
        // Convert headers to a plain object
        const responseHeaders: Record<string, string> = {};
        response.headers.forEach((value, key) => {
          responseHeaders[key] = value;
        });

        return {
          statusCode: response.status,
          headers: responseHeaders,
          body,
          duration,
        };
      } catch (error) {
        // Update error rate
        upstream.errorRate = upstream.errorRate * 0.9 + 0.1;

        // Determine if it was a timeout
        const isTimeout = error instanceof Error && error.name === "AbortError";

        throw new Error(
          isTimeout
            ? "Upstream request timeout"
            : `Upstream request failed: ${error instanceof Error ? error.message : "Unknown error"}`,
        );
      } finally {
        // Clean up
        clearTimeout(timeout);
        upstream.activeConnections--;
      }
    } catch (error) {
      logger.error("Proxy request failed", {
        error: error instanceof Error ? error.message : "Unknown error",
        upstream: upstream.url,
        path: context.path,
      });

      return {
        statusCode: 502,
        headers: { "content-type": "application/json" },
        body: {
          error: "Bad Gateway",
          message: error instanceof Error ? error.message : "Unknown error",
        },
        duration: 0,
      };
    }
  }

  private async cacheResponse(
    context: RequestContext,
    route: ApiRoute,
    response: any,
  ): Promise<void> {
    if (!route.caching.enabled || response.statusCode !== 200) {
      return;
    }

    const cacheKey = this.generateCacheKey(context, route);
    await this.cache.set(cacheKey, response, route.caching.ttl);
  }

  private async updateMetrics(
    context: RequestContext,
    response: any,
  ): Promise<void> {
    this.metrics.requests.total++;
    this.metrics.requests.byStatus[response.statusCode] =
      (this.metrics.requests.byStatus[response.statusCode] || 0) + 1;

    if (context.tenantId) {
      this.metrics.requests.byTenant[context.tenantId] =
        (this.metrics.requests.byTenant[context.tenantId] || 0) + 1;
    }

    if (context.route) {
      this.metrics.requests.byRoute[context.route.id] =
        (this.metrics.requests.byRoute[context.route.id] || 0) + 1;
    }

    if (response.statusCode >= 400) {
      this.metrics.errors.total++;
    }

    // Update latency metrics (simplified)
    this.metrics.latency.average =
      (this.metrics.latency.average + context.metrics.duration) / 2;
  }

  private createSuccessResponse(
    data: any,
    requestId: string,
    headers: Record<string, string> = {},
  ): any {
    return {
      statusCode: 200,
      headers: {
        "Content-Type": "application/json",
        "X-Request-ID": requestId,
        ...headers,
      },
      body: data,
    };
  }

  private createErrorResponse(
    statusCode: number,
    message: string,
    requestId: string,
    headers: Record<string, string> = {},
  ): any {
    return {
      statusCode,
      headers: {
        "Content-Type": "application/json",
        "X-Request-ID": requestId,
        ...headers,
      },
      body: {
        error: message,
        requestId,
        timestamp: new Date().toISOString(),
      },
    };
  }

  private generateTimeSeriesData(
    timeRange: { start: Date; end: Date },
    type: string,
  ): any[] {
    const data = [];
    const duration = timeRange.end.getTime() - timeRange.start.getTime();
    const intervals = Math.min(24, Math.floor(duration / (60 * 60 * 1000))); // Hourly intervals, max 24

    for (let i = 0; i < intervals; i++) {
      const timestamp = new Date(
        timeRange.start.getTime() + (i * duration) / intervals,
      );

      switch (type) {
        case "requests":
          data.push({ timestamp, count: Math.floor(Math.random() * 1000) });
          break;
        case "latency":
          data.push({ timestamp, p95: Math.random() * 500 });
          break;
        case "errors":
          data.push({ timestamp, count: Math.floor(Math.random() * 50) });
          break;
      }
    }

    return data;
  }

  private initializeDefaultRoutes(): void {
    // Health check route
    const healthRoute: ApiRoute = {
      id: "health_check",
      path: "/health",
      method: "GET",
      type: RouteType.REST,
      version: "v1",
      upstream: {
        servers: [
          {
            id: "health_server",
            url: "http://localhost:3000/health",
            weight: 1,
            healthy: true,
            lastHealthCheck: new Date(),
            responseTime: 10,
            errorRate: 0,
            activeConnections: 0,
          },
        ],
        loadBalancer: LoadBalanceStrategy.ROUND_ROBIN,
        healthCheck: {
          enabled: true,
          path: "/health",
          interval: 30,
          timeout: 5,
          healthyThreshold: 2,
          unhealthyThreshold: 3,
          expectedStatus: [200],
        },
        timeout: 5000,
        retries: 3,
      },
      authentication: {
        required: false,
        strategy: AuthStrategy.JWT,
      },
      rateLimit: {
        enabled: false,
        requests: 1000,
        window: 3600,
      },
      transformation: {},
      caching: {
        enabled: false,
        ttl: 300,
        varyBy: [],
      },
      monitoring: {
        metrics: true,
        logging: true,
        alerts: [],
      },
      active: true,
      createdAt: new Date(),
      updatedAt: new Date(),
    };

    this.routes.set(healthRoute.id, healthRoute);
  }

  private startHealthChecking(): void {
    this.healthCheckInterval = setInterval(async () => {
      for (const route of this.routes.values()) {
        if (!route.upstream.healthCheck.enabled) continue;

        for (const server of route.upstream.servers) {
          await this.performHealthCheck(server, route.upstream.healthCheck);
        }
      }
    }, 30000); // Every 30 seconds
  }

  private async performHealthCheck(
    server: UpstreamServer,
    config: HealthCheckConfig,
  ): Promise<void> {
    try {
      // Mock health check - would implement actual HTTP health check
      const healthy = Math.random() > 0.1; // 90% healthy
      server.healthy = healthy;
      server.lastHealthCheck = new Date();
      server.responseTime = Math.random() * 100;

      if (healthy) {
        this.metrics.upstream.healthy++;
      } else {
        this.metrics.upstream.unhealthy++;
      }
    } catch (error) {
      server.healthy = false;
      server.lastHealthCheck = new Date();
      this.metrics.upstream.unhealthy++;
    }
  }

  private startMetricsCollection(): void {
    setInterval(() => {
      // Calculate requests per second
      this.metrics.requests.perSecond = this.metrics.requests.total / 60; // Simplified

      // Calculate error rate
      this.metrics.errors.rate =
        this.metrics.requests.total > 0
          ? (this.metrics.errors.total / this.metrics.requests.total) * 100
          : 0;

      // Calculate cache hit rate
      const totalCacheRequests =
        this.metrics.cache.hits + this.metrics.cache.misses;
      this.metrics.cache.hitRate =
        totalCacheRequests > 0
          ? (this.metrics.cache.hits / totalCacheRequests) * 100
          : 0;
    }, 60000); // Every minute
  }
}

// Global instance
export const apiGateway = new ApiGateway();
