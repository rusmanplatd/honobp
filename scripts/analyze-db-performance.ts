#!/usr/bin/env bun
import { db } from '../src/db';
import { sql } from 'drizzle-orm';
import { logger } from '../src/utils/observability';

interface Recommendation {
  type: string;
  message: string;
  tables?: string[];
  indexes?: string[];
}

/**
 * This script analyzes database performance and suggests optimizations
 */
async function analyzeDbPerformance() {
  logger.info('Analyzing database performance...');
  
  try {
    // Check for missing indexes
    logger.info('Checking for missing indexes...');
    const missingIndexes = await db.execute(sql`
      SELECT
        schemaname || '.' || relname AS table_name,
        indexrelname AS index_name,
        idx_scan AS index_scans,
        seq_scan AS sequential_scans,
        seq_tup_read AS sequential_tuples_read,
        idx_tup_fetch AS index_tuples_fetched,
        CASE 
          WHEN seq_scan > 0 THEN 'High sequential scans - consider adding index'
          ELSE 'OK'
        END AS diagnosis
      FROM pg_stat_all_tables
      WHERE schemaname NOT IN ('pg_catalog', 'information_schema')
        AND seq_scan > idx_scan
        AND seq_scan > 10
      ORDER BY seq_scan DESC;
    `);
    
    if (missingIndexes.length > 0) {
      logger.warn('Potential missing indexes detected', { missingIndexes });
    } else {
      logger.info('No missing indexes detected');
    }
    
    // Check for unused indexes
    logger.info('Checking for unused indexes...');
    const unusedIndexes = await db.execute(sql`
      SELECT
        schemaname || '.' || relname AS table_name,
        indexrelname AS index_name,
        idx_scan AS index_scans,
        pg_size_pretty(pg_relation_size(indexrelid::regclass)) AS index_size
      FROM pg_stat_all_indexes
      WHERE schemaname NOT IN ('pg_catalog', 'information_schema')
        AND idx_scan < 10
        AND indexrelname NOT LIKE '%_pkey'
        AND indexrelname NOT LIKE '%_key'
      ORDER BY pg_relation_size(indexrelid::regclass) DESC;
    `);
    
    if (unusedIndexes.length > 0) {
      logger.warn('Potential unused indexes detected', { unusedIndexes });
    } else {
      logger.info('No unused indexes detected');
    }
    
    // Check for slow queries
    logger.info('Checking for slow queries...');
    const slowQueries = await db.execute(sql`
      SELECT
        query,
        calls,
        total_time,
        mean_time,
        rows
      FROM pg_stat_statements
      WHERE mean_time > 100  -- queries taking more than 100ms on average
      ORDER BY mean_time DESC
      LIMIT 10;
    `);
    
    if (slowQueries.length > 0) {
      logger.warn('Slow queries detected', { slowQueries });
    } else {
      logger.info('No slow queries detected');
    }
    
    // Check for table bloat
    logger.info('Checking for table bloat...');
    const tableBloat = await db.execute(sql`
      SELECT
        schemaname || '.' || relname AS table_name,
        n_dead_tup AS dead_tuples,
        n_live_tup AS live_tuples,
        CASE 
          WHEN n_dead_tup > n_live_tup * 0.2 THEN 'High dead tuples - consider VACUUM'
          ELSE 'OK'
        END AS diagnosis
      FROM pg_stat_all_tables
      WHERE schemaname NOT IN ('pg_catalog', 'information_schema')
        AND n_dead_tup > 1000
      ORDER BY n_dead_tup DESC;
    `);
    
    if (tableBloat.length > 0) {
      logger.warn('Table bloat detected', { tableBloat });
    } else {
      logger.info('No table bloat detected');
    }
    
    // Generate optimization recommendations
    logger.info('Generating optimization recommendations...');
    const recommendations: Recommendation[] = [];
    
    if (missingIndexes.length > 0) {
      recommendations.push({
        type: 'missing_indexes',
        message: 'Consider adding indexes to tables with high sequential scans',
        tables: missingIndexes.map(idx => idx.table_name as string)
      });
    }
    
    if (unusedIndexes.length > 0) {
      recommendations.push({
        type: 'unused_indexes',
        message: 'Consider removing unused indexes to improve write performance',
        indexes: unusedIndexes.map(idx => `${idx.table_name as string}.${idx.index_name as string}`)
      });
    }
    
    if (tableBloat.length > 0) {
      recommendations.push({
        type: 'table_bloat',
        message: 'Run VACUUM ANALYZE on tables with high dead tuple counts',
        tables: tableBloat.map(t => t.table_name as string)
      });
    }
    
    if (recommendations.length > 0) {
      logger.info('Optimization recommendations', { recommendations });
    } else {
      logger.info('No optimization recommendations - database appears to be performing well');
    }
    
    return {
      missingIndexes,
      unusedIndexes,
      slowQueries,
      tableBloat,
      recommendations
    };
  } catch (error) {
    logger.error('Database performance analysis failed', {
      error: error instanceof Error ? error.message : 'Unknown error',
      stack: error instanceof Error ? error.stack : undefined
    });
    throw error;
  }
}

// Run the script if executed directly
if (import.meta.main) {
  analyzeDbPerformance()
    .then(() => process.exit(0))
    .catch(() => process.exit(1));
} 