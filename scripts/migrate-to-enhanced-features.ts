#!/usr/bin/env bun

/**
 * Migration script to set up enhanced user features
 * 
 * This script:
 * 1. Creates the user_preferences table
 * 2. Adds enhanced profile fields to users table
 * 3. Adds customization fields to user_tenants table
 * 4. Creates the tenant_feature_flags table
 * 5. Sets up default preferences for existing users
 */

import { db } from '../src/db';
import { users, userTenants, tenants, userPreferences } from '../src/db/schema';
import { eq, sql } from 'drizzle-orm';
import { logger } from '../src/utils/observability/logger';
import fs from 'node:fs';
import path from 'node:path';
import { execSync } from 'node:child_process';

async function main() {
  try {
    logger.info('Starting migration to enhanced features...');
    
    // 1. Run the migration SQL file
    logger.info('Running database migration...');
    const migrationFile = path.join(process.cwd(), 'drizzle', '0003_user_preferences.sql');
    
    if (!fs.existsSync(migrationFile)) {
      logger.error(`Migration file not found: ${migrationFile}`);
      process.exit(1);
    }
    
    try {
      execSync('bun run db:migrate');
      logger.info('Database migration completed successfully');
    } catch (error) {
      logger.error('Failed to run database migration', { error });
      process.exit(1);
    }
    
    // 2. Set up default preferences for existing users
    logger.info('Setting up default preferences for existing users...');
    
    // Get all users
    const allUsers = await db.select({ id: users.id }).from(users);
    logger.info(`Found ${allUsers.length} users to process`);
    
    // Create default preferences for each user
    for (const user of allUsers) {
      // Check if user already has primary tenant
      const userTenantsList = await db
        .select({ tenantId: userTenants.tenantId, isPrimary: userTenants.isPrimary })
        .from(userTenants)
        .where(eq(userTenants.userId, user.id));
      
      const primaryTenant = userTenantsList.find(ut => ut.isPrimary);
      const defaultTenantId = primaryTenant?.tenantId || null;
      
      // Check if user already has preferences
      const existingPrefs = await db
        .select()
        .from(userPreferences)
        .where(eq(userPreferences.userId, user.id))
        .limit(1);
      
      if (existingPrefs.length === 0) {
        // Insert default preferences
        try {
          await db.insert(userPreferences).values({
            userId: user.id,
            theme: 'light',
            language: 'en',
            timezone: 'UTC',
            dateFormat: 'YYYY-MM-DD',
            timeFormat: 'HH:mm:ss',
            defaultTenantId,
            notifications: {},
            accessibility: {},
            customSettings: {}
          });
        } catch (error) {
          logger.warn(`Failed to create default preferences for user ${user.id}`, { error });
        }
      }
    }
    
    logger.info('Default preferences setup completed');
    
    // 3. Add display names to user_tenants based on tenant names
    logger.info('Setting up default display names for user tenants...');
    
    try {
      // Use raw SQL for this complex update
      await db.execute(sql`
        UPDATE user_tenants ut
        SET display_name = t.name
        FROM tenants t
        WHERE ut.tenant_id = t.id AND ut.display_name IS NULL
      `);
      logger.info('Default tenant display names set up successfully');
    } catch (error) {
      logger.warn('Failed to set up default tenant display names', { error });
    }
    
    logger.info('Migration to enhanced features completed successfully!');
    
  } catch (error) {
    logger.error('Migration failed', { 
      error: error instanceof Error ? error.message : 'Unknown error',
      stack: error instanceof Error ? error.stack : undefined
    });
    process.exit(1);
  }
}

main().catch(error => {
  logger.error('Unhandled error in migration script', { 
    error: error instanceof Error ? error.message : 'Unknown error',
    stack: error instanceof Error ? error.stack : undefined
  });
  process.exit(1);
}); 