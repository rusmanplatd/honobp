#!/usr/bin/env bun
import { exec } from 'child_process';
import { readdir } from 'fs/promises';
import path from 'path';
import { env } from '../src/config/env';
import { logger } from '../src/utils/observability';

/**
 * This script restores a database from a backup file
 */
async function restoreDatabase(backupFile?: string) {
  logger.info('Starting database restoration...');
  
  try {
    // Parse database URL to get connection details
    const dbUrl = new URL(env.DATABASE_URL);
    const host = dbUrl.hostname;
    const port = dbUrl.port || '5432';
    const database = dbUrl.pathname.substring(1); // Remove leading slash
    const username = dbUrl.username;
    
    // If no backup file is specified, use the most recent one
    if (!backupFile) {
      const backupDir = path.join(process.cwd(), 'backups');
      const files = await readdir(backupDir);
      
      // Filter SQL files and sort by name (which includes timestamp)
      const sqlFiles = files
        .filter(file => file.endsWith('.sql'))
        .sort()
        .reverse();
      
      if (sqlFiles.length === 0) {
        logger.error('No backup files found');
        return;
      }
      
      backupFile = path.join(backupDir, sqlFiles[0]);
      logger.info(`Using most recent backup file: ${sqlFiles[0]}`);
    }
    
    // Build the psql command to restore
    const command = `PGPASSWORD=${dbUrl.password} psql -h ${host} -p ${port} -U ${username} -d ${database} -f ${backupFile}`;
    
    // Execute the command
    logger.info(`Restoring database from ${backupFile}...`);
    
    return new Promise<void>((resolve, reject) => {
      exec(command, (error, stdout, stderr) => {
        if (error) {
          logger.error('Database restoration failed', {
            error: error.message,
            stderr
          });
          reject(error);
          return;
        }
        
        logger.info('Database restoration completed successfully!');
        resolve();
      });
    });
  } catch (error) {
    logger.error('Database restoration failed', {
      error: error instanceof Error ? error.message : 'Unknown error',
      stack: error instanceof Error ? error.stack : undefined
    });
    throw error;
  }
}

// Run the script if executed directly
if (import.meta.main) {
  // Get backup file from command line arguments if provided
  const backupFile = process.argv[2];
  
  restoreDatabase(backupFile)
    .then(() => process.exit(0))
    .catch(() => process.exit(1));
} 