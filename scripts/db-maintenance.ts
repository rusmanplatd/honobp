#!/usr/bin/env bun
import { db } from '../src/db';
import { sql } from 'drizzle-orm';
import { logger } from '../src/utils/observability';
import { env } from '../src/config/env';
import { exec } from 'child_process';

interface MaintenanceOptions {
  vacuum?: boolean;
  analyze?: boolean;
  reindex?: boolean;
  tables?: string[];
  full?: boolean;
}

/**
 * This script performs database maintenance tasks like vacuum and analyze
 */
async function performDbMaintenance(options: MaintenanceOptions) {
  const { vacuum = true, analyze = true, reindex = false, tables = [], full = false } = options;
  
  logger.info('Starting database maintenance...', { options });
  
  try {
    // Parse database URL to get connection details
    const dbUrl = new URL(env.DATABASE_URL);
    const host = dbUrl.hostname;
    const port = dbUrl.port || '5432';
    const database = dbUrl.pathname.substring(1); // Remove leading slash
    const username = dbUrl.username;
    
    // Get list of tables if not specified
    let tablesToProcess = tables;
    if (tablesToProcess.length === 0) {
      logger.info('Getting list of tables...');
      const result = await db.execute(sql`
        SELECT table_name
        FROM information_schema.tables
        WHERE table_schema = 'public'
          AND table_type = 'BASE TABLE';
      `);
      
      tablesToProcess = result.map(row => row.table_name as string);
      logger.info(`Found ${tablesToProcess.length} tables`);
    }
    
    // Perform vacuum
    if (vacuum) {
      const vacuumType = full ? 'VACUUM FULL' : 'VACUUM';
      logger.info(`Performing ${vacuumType}...`);
      
      for (const table of tablesToProcess) {
        logger.info(`${vacuumType} on table ${table}...`);
        
        // Use pg_dump command for vacuum as Drizzle doesn't support it directly
        const command = `PGPASSWORD=${dbUrl.password} psql -h ${host} -p ${port} -U ${username} -d ${database} -c "${vacuumType} ${table};"`;
        
        await new Promise<void>((resolve, reject) => {
          exec(command, (error, stdout, stderr) => {
            if (error) {
              logger.error(`Failed to vacuum table ${table}`, {
                error: error.message,
                stderr
              });
              reject(error);
              return;
            }
            
            logger.info(`${vacuumType} completed on table ${table}`);
            resolve();
          });
        });
      }
    }
    
    // Perform analyze
    if (analyze) {
      logger.info('Performing ANALYZE...');
      
      for (const table of tablesToProcess) {
        logger.info(`ANALYZE on table ${table}...`);
        
        // Use pg_dump command for analyze as Drizzle doesn't support it directly
        const command = `PGPASSWORD=${dbUrl.password} psql -h ${host} -p ${port} -U ${username} -d ${database} -c "ANALYZE ${table};"`;
        
        await new Promise<void>((resolve, reject) => {
          exec(command, (error, stdout, stderr) => {
            if (error) {
              logger.error(`Failed to analyze table ${table}`, {
                error: error.message,
                stderr
              });
              reject(error);
              return;
            }
            
            logger.info(`ANALYZE completed on table ${table}`);
            resolve();
          });
        });
      }
    }
    
    // Perform reindex
    if (reindex) {
      logger.info('Performing REINDEX...');
      
      for (const table of tablesToProcess) {
        logger.info(`REINDEX on table ${table}...`);
        
        // Use pg_dump command for reindex as Drizzle doesn't support it directly
        const command = `PGPASSWORD=${dbUrl.password} psql -h ${host} -p ${port} -U ${username} -d ${database} -c "REINDEX TABLE ${table};"`;
        
        await new Promise<void>((resolve, reject) => {
          exec(command, (error, stdout, stderr) => {
            if (error) {
              logger.error(`Failed to reindex table ${table}`, {
                error: error.message,
                stderr
              });
              reject(error);
              return;
            }
            
            logger.info(`REINDEX completed on table ${table}`);
            resolve();
          });
        });
      }
    }
    
    logger.info('Database maintenance completed successfully!');
  } catch (error) {
    logger.error('Database maintenance failed', {
      error: error instanceof Error ? error.message : 'Unknown error',
      stack: error instanceof Error ? error.stack : undefined
    });
    throw error;
  }
}

// Run the script if executed directly
if (import.meta.main) {
  // Parse command line arguments
  const args = process.argv.slice(2);
  const options: MaintenanceOptions = {
    vacuum: args.includes('--vacuum') || !args.includes('--no-vacuum'),
    analyze: args.includes('--analyze') || !args.includes('--no-analyze'),
    reindex: args.includes('--reindex'),
    full: args.includes('--full'),
    tables: []
  };
  
  // Parse tables
  const tablesIndex = args.indexOf('--tables');
  if (tablesIndex !== -1 && tablesIndex < args.length - 1) {
    options.tables = args[tablesIndex + 1].split(',');
  }
  
  performDbMaintenance(options)
    .then(() => process.exit(0))
    .catch(() => process.exit(1));
} 