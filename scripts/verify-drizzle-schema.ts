#!/usr/bin/env bun
import { db } from '../src/db';
import { users, notifications, mfaVerificationCodes } from '../src/db/schema';
import { eq } from 'drizzle-orm';
import { logger } from '../src/utils/observability';
import { readFileSync } from 'fs';
import { join } from 'path';

/**
 * This script verifies that the Drizzle schema is working correctly
 * by performing some basic database operations
 */
async function verifySchema() {
  logger.info('Verifying Drizzle schema...');
  
  try {
    // Try to query users
    logger.info('Querying users...');
    const userCount = await db.query.users.findMany({
      limit: 5
    });
    logger.info(`Found ${userCount.length} users`);
    
    // Try to query notifications
    logger.info('Querying notifications...');
    const notificationCount = await db.query.notifications.findMany({
      limit: 5
    });
    logger.info(`Found ${notificationCount.length} notifications`);
    
    // Try to query MFA verification codes
    logger.info('Querying MFA verification codes...');
    const mfaCount = await db.query.mfaVerificationCodes.findMany({
      limit: 5
    });
    logger.info(`Found ${mfaCount.length} MFA verification codes`);
    
    logger.info('Schema verification completed successfully!');
  } catch (error) {
    logger.error('Schema verification failed', {
      error: error instanceof Error ? error.message : 'Unknown error',
      stack: error instanceof Error ? error.stack : undefined
    });
    process.exit(1);
  }
}

// Run the script if executed directly
if (import.meta.main) {
  verifySchema()
    .then(() => process.exit(0))
    .catch(() => process.exit(1));
}

// Function to extract table names from migration file
function extractTableNamesFromMigration(migrationFilePath: string): string[] {
  try {
    const content = readFileSync(migrationFilePath, 'utf8');
    const tableRegex = /CREATE TABLE "([^"]+)"/g;
    const tables: string[] = [];
    let match;
    
    while ((match = tableRegex.exec(content)) !== null) {
      tables.push(match[1]);
    }
    
    return tables;
  } catch (error) {
    logger.error('Error extracting table names from migration:', {
      error: error instanceof Error ? error.message : 'Unknown error',
      stack: error instanceof Error ? error.stack : undefined,
    });
    return [];
  }
}

// Function to extract table names from schema file
function extractTableNamesFromSchema(schemaFilePath: string): string[] {
  try {
    const content = readFileSync(schemaFilePath, 'utf8');
    const tableRegex = /export const (\w+) = pgTable\('([^']+)'/g;
    const tables: string[] = [];
    let match;
    
    while ((match = tableRegex.exec(content)) !== null) {
      tables.push(match[2]);
    }
    
    return tables;
  } catch (error) {
    logger.error('Error extracting table names from schema:', {
      error: error instanceof Error ? error.message : 'Unknown error',
      stack: error instanceof Error ? error.stack : undefined,
    });
    return [];
  }
}

// Main function
async function verifySchema() {
  const migrationFilePath = join(process.cwd(), 'drizzle', '0000_slippery_starjammers.sql');
  const schemaFilePath = join(process.cwd(), 'src', 'db', 'schema.ts');
  
  // Extract table names
  const migrationTables = extractTableNamesFromMigration(migrationFilePath);
  const schemaTables = extractTableNamesFromSchema(schemaFilePath);
  
  logger.info(`Found ${migrationTables.length} tables in migration file`);
  logger.info(`Found ${schemaTables.length} tables in schema file`);
  
  // Find missing tables
  const missingTables = migrationTables.filter(table => !schemaTables.includes(table));
  
  if (missingTables.length === 0) {
    logger.info('✅ All tables from migration are present in schema.ts');
  } else {
    logger.error(`❌ Found ${missingTables.length} tables missing from schema.ts:`, { missingTables });
    
    // Suggest variable names for missing tables
    const suggestions = missingTables.map(tableName => {
      const camelCaseName = tableName
        .replace(/_([a-z])/g, (_, letter) => letter.toUpperCase())
        .replace(/^([A-Z])/, (_, letter) => letter.toLowerCase());
      
      return {
        tableName,
        variableName: camelCaseName,
        schemaCode: `export const ${camelCaseName} = pgTable('${tableName}', { /* ... */ });`
      };
    });
    
    logger.info('Suggested variable names for missing tables:', { suggestions });
  }
  
  // Find extra tables in schema that aren't in migration
  const extraTables = schemaTables.filter(table => !migrationTables.includes(table));
  
  if (extraTables.length > 0) {
    logger.warn(`⚠️ Found ${extraTables.length} tables in schema.ts that aren't in migration:`, { extraTables });
  }
  
  return {
    success: missingTables.length === 0,
    missingTables,
    extraTables
  };
}

// Run the verification
verifySchema().then(result => {
  if (!result.success) {
    process.exit(1);
  }
}).catch(error => {
  logger.error('Error verifying schema:', {
    error: error instanceof Error ? error.message : 'Unknown error',
    stack: error instanceof Error ? error.stack : undefined,
  });
  process.exit(1);
}); 