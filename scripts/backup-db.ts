#!/usr/bin/env bun
import { exec } from 'child_process';
import { mkdir, writeFile } from 'fs/promises';
import { statSync } from 'fs';
import path from 'path';
import { env } from '../src/config/env';
import { logger } from '../src/utils/observability';

/**
 * This script creates a backup of the database
 */
async function backupDatabase() {
  logger.info('Starting database backup...');
  
  try {
    // Parse database URL to get connection details
    const dbUrl = new URL(env.DATABASE_URL);
    const host = dbUrl.hostname;
    const port = dbUrl.port || '5432';
    const database = dbUrl.pathname.substring(1); // Remove leading slash
    const username = dbUrl.username;
    
    // Create backup directory if it doesn't exist
    const backupDir = path.join(process.cwd(), 'backups');
    await mkdir(backupDir, { recursive: true });
    
    // Generate backup filename with timestamp
    const timestamp = new Date().toISOString().replace(/[:.]/g, '-');
    const backupFile = path.join(backupDir, `${database}_${timestamp}.sql`);
    
    // Build the pg_dump command
    const command = `PGPASSWORD=${dbUrl.password} pg_dump -h ${host} -p ${port} -U ${username} -d ${database} -F p -f ${backupFile}`;
    
    // Execute the command
    logger.info(`Backing up database to ${backupFile}...`);
    
    return new Promise<void>((resolve, reject) => {
      exec(command, (error, stdout, stderr) => {
        if (error) {
          logger.error('Database backup failed', {
            error: error.message,
            stderr
          });
          reject(error);
          return;
        }
        
        logger.info('Database backup completed successfully!', {
          backupFile,
          size: `${Math.round(statSync(backupFile).size / 1024)} KB`
        });
        
        // Create a metadata file with backup information
        const metadata = {
          timestamp: new Date().toISOString(),
          database,
          host,
          backupFile: path.basename(backupFile),
          schemaVersion: '0.2.0'
        };
        
        const metadataFile = path.join(backupDir, `${database}_${timestamp}.json`);
        writeFile(metadataFile, JSON.stringify(metadata, null, 2))
          .then(() => {
            logger.info('Backup metadata saved', { metadataFile });
            resolve();
          })
          .catch((err) => {
            logger.error('Failed to save backup metadata', { error: err.message });
            reject(err);
          });
      });
    });
  } catch (error) {
    logger.error('Database backup failed', {
      error: error instanceof Error ? error.message : 'Unknown error',
      stack: error instanceof Error ? error.stack : undefined
    });
    throw error;
  }
}

// Run the script if executed directly
if (import.meta.main) {
  backupDatabase()
    .then(() => process.exit(0))
    .catch(() => process.exit(1));
} 