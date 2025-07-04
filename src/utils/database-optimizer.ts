/**
 * Database Query Optimization Utility
 *
 * Provides intelligent query optimization, connection pooling management,
 * and performance monitoring for database operations.
 */

import { db } from "../db";
import { sql } from "drizzle-orm";
import { logger } from "./observability";
import { getCache } from "./cache";

interface QueryMetrics {
  query: string;
  duration: number;
  timestamp: number;
  parameters?: any[];
  rowCount?: number;
  cached?: boolean;
}

interface QueryOptimizationRule {
  pattern: RegExp;
  optimization: (
    query: string,
    params?: any[],
  ) => { query: string; params?: any[] };
  description: string;
}

interface ConnectionPoolMetrics {
  activeConnections: number;
  idleConnections: number;
  totalConnections: number;
  waitingCount: number;
  maxConnections: number;
}

export class DatabaseOptimizer {
  private queryMetrics: Map<string, QueryMetrics[]> = new Map();
  private slowQueryThreshold = 1000; // 1 second
  private queryCache = new Map<
    string,
    { result: any; timestamp: number; ttl: number }
  >();
  private optimizationRules: QueryOptimizationRule[] = [];
  private connectionPoolStats: ConnectionPoolMetrics = {
    activeConnections: 0,
    idleConnections: 0,
    totalConnections: 0,
    waitingCount: 0,
    maxConnections: 10,
  };
  private cache = getCache();

  constructor() {
    this.initializeOptimizationRules();
    this.startMetricsCollection();
  }

  /**
   * Initialize query optimization rules
   */
  private initializeOptimizationRules(): void {
    this.optimizationRules = [
      {
        pattern: /SELECT \* FROM/i,
        optimization: (query: string) => ({
          query: query.replace(/SELECT \*/i, "SELECT specific_columns"),
          description: "Avoid SELECT * - specify needed columns",
        }),
        description: "Replace SELECT * with specific columns",
      },
      {
        pattern: /WHERE.*IN\s*\([^)]{100,}\)/i,
        optimization: (query: string, params?: any[]) => {
          // Split large IN clauses into batches
          if (params && params.length > 100) {
            return {
              query: query.replace(/IN\s*\([^)]+\)/i, "IN (VALUES ...)"),
              params: params.slice(0, 100),
            };
          }
          return { query, params };
        },
        description: "Split large IN clauses into smaller batches",
      },
      {
        pattern: /ORDER BY.*LIMIT\s+\d+\s+OFFSET\s+\d+/i,
        optimization: (query: string) => ({
          query: query.replace(/OFFSET\s+(\d+)/i, (match, offset) => {
            const offsetNum = parseInt(offset);
            if (offsetNum > 10000) {
              return "OFFSET 10000 -- Large offset detected, consider cursor-based pagination";
            }
            return match;
          }),
        }),
        description: "Optimize large OFFSET with cursor-based pagination",
      },
    ];
  }

  /**
   * Execute optimized query with performance monitoring
   */
  async executeOptimizedQuery<T>(
    queryFn: () => Promise<T>,
    queryString: string,
    params?: any[],
    cacheKey?: string,
    cacheTtl: number = 300,
  ): Promise<T> {
    const startTime = Date.now();
    const queryHash = this.hashQuery(queryString, params);

    // Check cache first if cache key provided
    if (cacheKey) {
      const cached = await this.getCachedResult<T>(cacheKey);
      if (cached) {
        this.recordMetrics(queryString, Date.now() - startTime, 0, true);
        return cached;
      }
    }

    try {
      // Apply optimization rules
      const optimized = this.applyOptimizations(queryString, params);

      // Execute query
      const result = await queryFn();
      const duration = Date.now() - startTime;

      // Record metrics
      this.recordMetrics(
        optimized.query,
        duration,
        Array.isArray(result) ? result.length : 1,
      );

      // Cache result if cache key provided
      if (cacheKey && duration < this.slowQueryThreshold) {
        await this.cacheResult(cacheKey, result, cacheTtl);
      }

      // Log slow queries
      if (duration > this.slowQueryThreshold) {
        logger.warn("Slow query detected", {
          query: optimized.query,
          duration,
          params: optimized.params,
        });
      }

      return result;
    } catch (error) {
      const duration = Date.now() - startTime;
      logger.error("Query execution failed", {
        query: queryString,
        duration,
        error: error instanceof Error ? error.message : "Unknown error",
      });
      throw error;
    }
  }

  /**
   * Batch execute multiple queries with optimization
   */
  async executeBatch<T>(
    queries: Array<{
      queryFn: () => Promise<T>;
      queryString: string;
      params?: any[];
      cacheKey?: string;
    }>,
  ): Promise<T[]> {
    const batchStartTime = Date.now();

    // Group similar queries for potential optimization
    const groupedQueries = this.groupSimilarQueries(queries);

    try {
      const results = await Promise.all(
        groupedQueries.map(async (group) => {
          if (group.length === 1) {
            return this.executeOptimizedQuery(
              group[0].queryFn,
              group[0].queryString,
              group[0].params,
              group[0].cacheKey,
            );
          }

          // Execute similar queries in parallel with shared optimization
          const results = await Promise.all(
            group.map((query) =>
              this.executeOptimizedQuery(
                query.queryFn,
                query.queryString,
                query.params,
                query.cacheKey,
              ),
            ),
          );
          return results;
        }),
      );

      const batchDuration = Date.now() - batchStartTime;
      logger.debug("Batch query execution completed", {
        queryCount: queries.length,
        duration: batchDuration,
        averageDuration: batchDuration / queries.length,
      });

      return results.flat();
    } catch (error) {
      logger.error("Batch query execution failed", {
        queryCount: queries.length,
        error: error instanceof Error ? error.message : "Unknown error",
      });
      throw error;
    }
  }

  /**
   * Get query performance insights
   */
  getQueryInsights(): {
    slowQueries: QueryMetrics[];
    frequentQueries: { query: string; count: number; avgDuration: number }[];
    cacheHitRate: number;
    recommendations: string[];
  } {
    const allMetrics = Array.from(this.queryMetrics.values()).flat();

    // Find slow queries
    const slowQueries = allMetrics
      .filter((m) => m.duration > this.slowQueryThreshold)
      .sort((a, b) => b.duration - a.duration)
      .slice(0, 10);

    // Find frequent queries
    const queryFrequency = new Map<
      string,
      { count: number; totalDuration: number }
    >();
    allMetrics.forEach((metric) => {
      const existing = queryFrequency.get(metric.query) || {
        count: 0,
        totalDuration: 0,
      };
      queryFrequency.set(metric.query, {
        count: existing.count + 1,
        totalDuration: existing.totalDuration + metric.duration,
      });
    });

    const frequentQueries = Array.from(queryFrequency.entries())
      .map(([query, stats]) => ({
        query,
        count: stats.count,
        avgDuration: stats.totalDuration / stats.count,
      }))
      .sort((a, b) => b.count - a.count)
      .slice(0, 10);

    // Calculate cache hit rate
    const cachedQueries = allMetrics.filter((m) => m.cached).length;
    const cacheHitRate =
      allMetrics.length > 0 ? cachedQueries / allMetrics.length : 0;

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
      recommendations,
    };
  }

  /**
   * Optimize connection pool settings
   */
  async optimizeConnectionPool(): Promise<{
    currentSettings: ConnectionPoolMetrics;
    recommendations: string[];
    optimizedSettings?: Partial<ConnectionPoolMetrics>;
  }> {
    const currentMetrics = await this.getConnectionPoolMetrics();
    const recommendations: string[] = [];
    let optimizedSettings: Partial<ConnectionPoolMetrics> = {};

    // Analyze connection usage patterns
    const utilizationRate =
      currentMetrics.activeConnections / currentMetrics.maxConnections;

    if (utilizationRate > 0.8) {
      recommendations.push(
        "High connection utilization detected. Consider increasing max connections.",
      );
      optimizedSettings.maxConnections = Math.min(
        currentMetrics.maxConnections * 1.5,
        50,
      );
    }

    if (currentMetrics.waitingCount > 0) {
      recommendations.push(
        "Connections are waiting. Consider optimizing query performance or increasing pool size.",
      );
    }

    if (utilizationRate < 0.3 && currentMetrics.maxConnections > 5) {
      recommendations.push(
        "Low connection utilization. Consider reducing max connections to save resources.",
      );
      optimizedSettings.maxConnections = Math.max(
        currentMetrics.maxConnections * 0.8,
        5,
      );
    }

    return {
      currentSettings: currentMetrics,
      recommendations,
      optimizedSettings:
        Object.keys(optimizedSettings).length > 0
          ? optimizedSettings
          : undefined,
    };
  }

  /**
   * Create optimized query builder for common patterns
   */
  createOptimizedQueryBuilder() {
    return {
      /**
       * Optimized pagination query
       */
      paginate: async <T>(
        baseQuery: any,
        page: number,
        limit: number,
        cursorColumn?: string,
        cursorValue?: any,
      ) => {
        const offset = (page - 1) * limit;

        // Use cursor-based pagination for large offsets
        if (offset > 10000 && cursorColumn && cursorValue) {
          return baseQuery
            .where(sql`${cursorColumn} > ${cursorValue}`)
            .limit(limit);
        }

        return baseQuery.offset(offset).limit(limit);
      },

      /**
       * Optimized batch insert
       */
      batchInsert: async <T>(
        table: any,
        data: T[],
        batchSize: number = 1000,
      ) => {
        const results = [];

        for (let i = 0; i < data.length; i += batchSize) {
          const batch = data.slice(i, i + batchSize);
          const result = await db.insert(table).values(batch).returning();
          results.push(...result);
        }

        return results;
      },

      /**
       * Optimized bulk update
       */
      bulkUpdate: async <T>(
        table: any,
        updates: Array<{ where: any; set: Partial<T> }>,
        batchSize: number = 500,
      ) => {
        const results = [];

        for (let i = 0; i < updates.length; i += batchSize) {
          const batch = updates.slice(i, i + batchSize);
          const batchResults = await Promise.all(
            batch.map((update) =>
              db.update(table).set(update.set).where(update.where).returning(),
            ),
          );
          results.push(...batchResults.flat());
        }

        return results;
      },
    };
  }

  // Private helper methods
  private hashQuery(query: string, params?: any[]): string {
    return `${query}:${JSON.stringify(params || [])}`;
  }

  private applyOptimizations(
    query: string,
    params?: any[],
  ): { query: string; params?: any[] } {
    let optimizedQuery = query;
    let optimizedParams = params;

    for (const rule of this.optimizationRules) {
      if (rule.pattern.test(optimizedQuery)) {
        const result = rule.optimization(optimizedQuery, optimizedParams);
        optimizedQuery = result.query;
        optimizedParams = result.params || optimizedParams;

        logger.debug("Applied query optimization", {
          rule: rule.description,
          originalQuery: query.substring(0, 100),
          optimizedQuery: optimizedQuery.substring(0, 100),
        });
      }
    }

    return { query: optimizedQuery, params: optimizedParams };
  }

  private recordMetrics(
    query: string,
    duration: number,
    rowCount: number,
    cached: boolean = false,
  ): void {
    const queryKey = query.substring(0, 100); // Use first 100 chars as key
    const metrics = this.queryMetrics.get(queryKey) || [];

    metrics.push({
      query: queryKey,
      duration,
      timestamp: Date.now(),
      rowCount,
      cached,
    });

    // Keep only last 100 metrics per query
    if (metrics.length > 100) {
      metrics.splice(0, metrics.length - 100);
    }

    this.queryMetrics.set(queryKey, metrics);
  }

  private async getCachedResult<T>(cacheKey: string): Promise<T | null> {
    try {
      return await this.cache.get<T>(cacheKey);
    } catch (error) {
      logger.warn("Cache retrieval failed", { cacheKey, error });
      return null;
    }
  }

  private async cacheResult<T>(
    cacheKey: string,
    result: T,
    ttl: number,
  ): Promise<void> {
    try {
      await this.cache.set(cacheKey, result, ttl, ["query_cache"]);
    } catch (error) {
      logger.warn("Cache storage failed", { cacheKey, error });
    }
  }

  private groupSimilarQueries<T>(
    queries: Array<{
      queryFn: () => Promise<T>;
      queryString: string;
      params?: any[];
      cacheKey?: string;
    }>,
  ): Array<Array<(typeof queries)[0]>> {
    const groups = new Map<string, Array<(typeof queries)[0]>>();

    queries.forEach((query) => {
      // Group by query pattern (first 50 characters)
      const pattern = query.queryString.substring(0, 50);
      const group = groups.get(pattern) || [];
      group.push(query);
      groups.set(pattern, group);
    });

    return Array.from(groups.values());
  }

  private async getConnectionPoolMetrics(): Promise<ConnectionPoolMetrics> {
    // This would typically integrate with your database connection pool
    // For now, return mock data - implement based on your specific database driver
    return this.connectionPoolStats;
  }

  private generateRecommendations(
    slowQueries: QueryMetrics[],
    frequentQueries: { query: string; count: number; avgDuration: number }[],
    cacheHitRate: number,
  ): string[] {
    const recommendations: string[] = [];

    if (slowQueries.length > 0) {
      recommendations.push(
        `Found ${slowQueries.length} slow queries. Consider adding indexes or optimizing query structure.`,
      );
    }

    if (cacheHitRate < 0.3) {
      recommendations.push(
        "Low cache hit rate. Consider implementing more aggressive caching strategies.",
      );
    }

    const heavyQueries = frequentQueries.filter(
      (q) => q.count > 100 && q.avgDuration > 500,
    );
    if (heavyQueries.length > 0) {
      recommendations.push(
        `Found ${heavyQueries.length} frequently executed slow queries. These should be prioritized for optimization.`,
      );
    }

    if (recommendations.length === 0) {
      recommendations.push(
        "Database performance looks good! No immediate optimizations needed.",
      );
    }

    return recommendations;
  }

  private startMetricsCollection(): void {
    // Clean up old metrics every hour
    setInterval(
      () => {
        const oneHourAgo = Date.now() - 60 * 60 * 1000;

        for (const [query, metrics] of this.queryMetrics.entries()) {
          const recentMetrics = metrics.filter((m) => m.timestamp > oneHourAgo);
          if (recentMetrics.length === 0) {
            this.queryMetrics.delete(query);
          } else {
            this.queryMetrics.set(query, recentMetrics);
          }
        }
      },
      60 * 60 * 1000,
    ); // Every hour
  }
}

// Export singleton instance
export const dbOptimizer = new DatabaseOptimizer();

// Helper functions for common use cases
export async function optimizedQuery<T>(
  queryFn: () => Promise<T>,
  queryString: string,
  params?: any[],
  cacheKey?: string,
): Promise<T> {
  return dbOptimizer.executeOptimizedQuery(
    queryFn,
    queryString,
    params,
    cacheKey,
  );
}

export async function optimizedBatchQuery<T>(
  queries: Array<{
    queryFn: () => Promise<T>;
    queryString: string;
    params?: any[];
    cacheKey?: string;
  }>,
): Promise<T[]> {
  return dbOptimizer.executeBatch(queries);
}

export function getQueryBuilder() {
  return dbOptimizer.createOptimizedQueryBuilder();
}
