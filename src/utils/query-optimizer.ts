/**
 * Query Optimizer Utility
 *
 * Provides intelligent query optimization, result caching, and performance monitoring
 * for database operations with multi-tenant support.
 */

import { db } from "../db";
import { sql } from "drizzle-orm";
import { logger } from "./observability";
import { getCache } from "./cache";
import { getTenantId } from "./tenantUtils";
import type { Context } from "hono";

interface QueryStats {
  query: string;
  executionTime: number;
  rowCount: number;
  timestamp: number;
  tenantId?: string;
  cacheHit: boolean;
  parameters?: any[];
}

interface OptimizationResult<T> {
  data: T;
  fromCache: boolean;
  executionTime: number;
  queryHash: string;
}

export class QueryOptimizer {
  private cache = getCache("query");
  private queryStats: Map<string, QueryStats[]> = new Map();
  private slowQueryThreshold = 1000; // 1 second
  private cacheDefaultTtl = 300; // 5 minutes

  constructor() {
    this.startStatsCleanup();
  }

  /**
   * Execute an optimized query with intelligent caching
   */
  async executeOptimized<T>(
    queryFn: () => Promise<T>,
    options: {
      cacheKey?: string;
      cacheTtl?: number;
      tenantId?: string;
      context?: Context;
      queryName?: string;
      skipCache?: boolean;
    } = {},
  ): Promise<OptimizationResult<T>> {
    const startTime = performance.now();
    const tenantId =
      options.tenantId ||
      (options.context && getTenantId(options.context)) ||
      undefined;
    const cacheKey = this.buildCacheKey(options.cacheKey, tenantId);
    const queryHash = this.generateQueryHash(cacheKey, options.queryName);

    // Check cache first
    if (!options.skipCache && cacheKey) {
      const cached = await this.getCachedResult<T>(cacheKey);
      if (cached) {
        const executionTime = performance.now() - startTime;
        this.recordStats(queryHash, executionTime, 0, tenantId, true);

        return {
          data: cached,
          fromCache: true,
          executionTime,
          queryHash,
        };
      }
    }

    try {
      // Execute query
      const result = await queryFn();
      const executionTime = performance.now() - startTime;
      const rowCount = Array.isArray(result) ? result.length : 1;

      // Record stats
      this.recordStats(queryHash, executionTime, rowCount, tenantId, false);

      // Cache result if applicable
      if (
        cacheKey &&
        !options.skipCache &&
        executionTime < this.slowQueryThreshold
      ) {
        const ttl = options.cacheTtl || this.cacheDefaultTtl;
        await this.cacheResult(cacheKey, result, ttl);
      }

      // Log slow queries
      if (executionTime > this.slowQueryThreshold) {
        logger.warn("Slow query detected", {
          queryName: options.queryName || "unknown",
          executionTime,
          tenantId,
          rowCount,
        });
      }

      return {
        data: result,
        fromCache: false,
        executionTime,
        queryHash,
      };
    } catch (error) {
      const executionTime = performance.now() - startTime;
      logger.error("Query execution failed", {
        queryName: options.queryName || "unknown",
        executionTime,
        tenantId,
        error: error instanceof Error ? error.message : "Unknown error",
      });
      throw error;
    }
  }

  /**
   * Execute multiple queries in parallel with optimization
   */
  async executeBatch<T>(
    queries: Array<{
      queryFn: () => Promise<T>;
      cacheKey?: string;
      cacheTtl?: number;
      queryName?: string;
    }>,
    options: {
      tenantId?: string;
      context?: Context;
      maxConcurrency?: number;
    } = {},
  ): Promise<OptimizationResult<T>[]> {
    const { maxConcurrency = 10 } = options;
    const results: OptimizationResult<T>[] = [];

    // Process queries in batches to control concurrency
    for (let i = 0; i < queries.length; i += maxConcurrency) {
      const batch = queries.slice(i, i + maxConcurrency);

      const batchResults = await Promise.all(
        batch.map((query) =>
          this.executeOptimized(query.queryFn, {
            cacheKey: query.cacheKey,
            cacheTtl: query.cacheTtl,
            queryName: query.queryName,
            tenantId: options.tenantId,
            context: options.context,
          }),
        ),
      );

      results.push(...batchResults);
    }

    return results;
  }

  /**
   * Get query performance insights
   */
  getQueryInsights(tenantId?: string): {
    slowQueries: QueryStats[];
    frequentQueries: Array<{
      query: string;
      count: number;
      avgExecutionTime: number;
    }>;
    cacheHitRate: number;
    totalQueries: number;
    recommendations: string[];
  } {
    const allStats = Array.from(this.queryStats.values()).flat();
    const filteredStats = tenantId
      ? allStats.filter((stat) => stat.tenantId === tenantId)
      : allStats;

    // Slow queries
    const slowQueries = filteredStats
      .filter((stat) => stat.executionTime > this.slowQueryThreshold)
      .sort((a, b) => b.executionTime - a.executionTime)
      .slice(0, 10);

    // Frequent queries
    const queryFrequency = new Map<
      string,
      { count: number; totalTime: number }
    >();
    filteredStats.forEach((stat) => {
      const existing = queryFrequency.get(stat.query) || {
        count: 0,
        totalTime: 0,
      };
      queryFrequency.set(stat.query, {
        count: existing.count + 1,
        totalTime: existing.totalTime + stat.executionTime,
      });
    });

    const frequentQueries = Array.from(queryFrequency.entries())
      .map(([query, stats]) => ({
        query,
        count: stats.count,
        avgExecutionTime: stats.totalTime / stats.count,
      }))
      .sort((a, b) => b.count - a.count)
      .slice(0, 10);

    // Cache hit rate
    const cacheHits = filteredStats.filter((stat) => stat.cacheHit).length;
    const cacheHitRate =
      filteredStats.length > 0 ? cacheHits / filteredStats.length : 0;

    // Generate recommendations
    const recommendations = this.generateRecommendations(
      slowQueries,
      frequentQueries,
      cacheHitRate,
    );

    return {
      slowQueries,
      frequentQueries,
      cacheHitRate,
      totalQueries: filteredStats.length,
      recommendations,
    };
  }

  /**
   * Warm up cache for frequently used queries
   */
  async warmupCache(
    queries: Array<{
      queryFn: () => Promise<any>;
      cacheKey: string;
      cacheTtl?: number;
      queryName?: string;
    }>,
    tenantId?: string,
  ): Promise<void> {
    logger.info("Starting cache warmup", {
      queryCount: queries.length,
      tenantId,
    });

    const results = await Promise.allSettled(
      queries.map((query) =>
        this.executeOptimized(query.queryFn, {
          cacheKey: query.cacheKey,
          cacheTtl: query.cacheTtl,
          queryName: query.queryName,
          tenantId,
        }),
      ),
    );

    const successful = results.filter(
      (result) => result.status === "fulfilled",
    ).length;
    const failed = results.length - successful;

    logger.info("Cache warmup completed", { successful, failed, tenantId });
  }

  /**
   * Invalidate cache entries by pattern or tenant
   */
  async invalidateCache(pattern?: string, tenantId?: string): Promise<number> {
    if (tenantId) {
      // Invalidate all cache entries for a specific tenant
      const keys = await this.cache.keys(`*:tenant:${tenantId}:*`);
      await Promise.all(keys.map((key) => this.cache.del(key)));
      return keys.length;
    }

    if (pattern) {
      const keys = await this.cache.keys(pattern);
      await Promise.all(keys.map((key) => this.cache.del(key)));
      return keys.length;
    }

    return 0;
  }

  private buildCacheKey(
    baseKey?: string,
    tenantId?: string,
  ): string | undefined {
    if (!baseKey) return undefined;
    return tenantId ? `${baseKey}:tenant:${tenantId}` : baseKey;
  }

  private generateQueryHash(cacheKey?: string, queryName?: string): string {
    const base = cacheKey || queryName || "unknown";
    return `query:${base}:${Date.now()}`;
  }

  private async getCachedResult<T>(cacheKey: string): Promise<T | null> {
    try {
      return await this.cache.get<T>(cacheKey);
    } catch (error) {
      logger.error("Cache retrieval error", { error, cacheKey });
      return null;
    }
  }

  private async cacheResult<T>(
    cacheKey: string,
    result: T,
    ttl: number,
  ): Promise<void> {
    try {
      await this.cache.set(cacheKey, result, ttl);
    } catch (error) {
      logger.error("Cache storage error", { error, cacheKey });
    }
  }

  private recordStats(
    queryHash: string,
    executionTime: number,
    rowCount: number,
    tenantId?: string,
    cacheHit: boolean = false,
  ): void {
    const stats = this.queryStats.get(queryHash) || [];

    stats.push({
      query: queryHash,
      executionTime,
      rowCount,
      timestamp: Date.now(),
      tenantId,
      cacheHit,
    });

    // Keep only last 100 stats per query
    if (stats.length > 100) {
      stats.splice(0, stats.length - 100);
    }

    this.queryStats.set(queryHash, stats);
  }

  private generateRecommendations(
    slowQueries: QueryStats[],
    frequentQueries: Array<{
      query: string;
      count: number;
      avgExecutionTime: number;
    }>,
    cacheHitRate: number,
  ): string[] {
    const recommendations: string[] = [];

    if (slowQueries.length > 0) {
      recommendations.push(
        `Found ${slowQueries.length} slow queries. Consider optimization or indexing.`,
      );
    }

    if (cacheHitRate < 0.4) {
      recommendations.push(
        "Low cache hit rate. Consider implementing more caching strategies.",
      );
    }

    const frequentSlowQueries = frequentQueries.filter(
      (q) => q.count > 50 && q.avgExecutionTime > 500,
    );
    if (frequentSlowQueries.length > 0) {
      recommendations.push(
        `Found ${frequentSlowQueries.length} frequently executed slow queries. These should be prioritized for optimization.`,
      );
    }

    if (recommendations.length === 0) {
      recommendations.push("Query performance looks good!");
    }

    return recommendations;
  }

  private startStatsCleanup(): void {
    // Clean up old stats every hour
    setInterval(
      () => {
        const oneHourAgo = Date.now() - 60 * 60 * 1000;

        for (const [query, stats] of this.queryStats.entries()) {
          const recentStats = stats.filter(
            (stat) => stat.timestamp > oneHourAgo,
          );
          if (recentStats.length === 0) {
            this.queryStats.delete(query);
          } else {
            this.queryStats.set(query, recentStats);
          }
        }
      },
      60 * 60 * 1000,
    );
  }
}

// Global instance
export const queryOptimizer = new QueryOptimizer();

// Convenience functions
export async function optimizeQuery<T>(
  queryFn: () => Promise<T>,
  cacheKey?: string,
  options?: {
    cacheTtl?: number;
    tenantId?: string;
    context?: Context;
    queryName?: string;
  },
): Promise<T> {
  const result = await queryOptimizer.executeOptimized(queryFn, {
    cacheKey,
    ...options,
  });
  return result.data;
}

export async function optimizeBatchQueries<T>(
  queries: Array<{
    queryFn: () => Promise<T>;
    cacheKey?: string;
    cacheTtl?: number;
    queryName?: string;
  }>,
  options?: {
    tenantId?: string;
    context?: Context;
    maxConcurrency?: number;
  },
): Promise<T[]> {
  const results = await queryOptimizer.executeBatch(queries, options);
  return results.map((result) => result.data);
}
