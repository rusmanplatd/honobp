#!/usr/bin/env bun
/**
 * Migration script to transition from single-tenant to multi-tenant user model
 * 
 * This script:
 * 1. Creates the user_tenants table if it doesn't exist
 * 2. Migrates existing user-tenant relationships to the new table
 * 3. Sets the primary tenant for each user
 */

import { db } from '../src/db';
import { users, tenants, userTenants } from '../src/db/schema';
import { eq, isNotNull } from 'drizzle-orm';
import { sql } from 'drizzle-orm';

async function main() {
  console.log('Starting migration to multi-tenant user model...');
  
  try {
    // Check if user_tenants table exists
    const tableExists = await db.execute(sql`
      SELECT EXISTS (
        SELECT FROM information_schema.tables 
        WHERE table_name = 'user_tenants'
      );
    `);
    
    if (!tableExists.rows[0].exists) {
      console.log('Creating user_tenants table...');
      
      await db.execute(sql`
        CREATE TABLE IF NOT EXISTS "user_tenants" (
          "user_id" integer NOT NULL,
          "tenant_id" integer NOT NULL,
          "is_primary" boolean NOT NULL DEFAULT false,
          "created_at" timestamp DEFAULT now(),
          PRIMARY KEY ("user_id", "tenant_id"),
          CONSTRAINT "user_tenants_user_id_users_id_fk" FOREIGN KEY ("user_id") REFERENCES "users"("id") ON DELETE CASCADE,
          CONSTRAINT "user_tenants_tenant_id_tenants_id_fk" FOREIGN KEY ("tenant_id") REFERENCES "tenants"("id") ON DELETE CASCADE
        );
        
        CREATE INDEX "idx_user_tenants_user_id" ON "user_tenants" ("user_id");
        CREATE INDEX "idx_user_tenants_tenant_id" ON "user_tenants" ("tenant_id");
        CREATE INDEX "idx_user_tenants_is_primary" ON "user_tenants" ("is_primary");
      `);
    }
    
    // Check if users table has tenant_id column
    const tenantIdColumnExists = await db.execute(sql`
      SELECT EXISTS (
        SELECT FROM information_schema.columns 
        WHERE table_name = 'users' AND column_name = 'tenant_id'
      );
    `);
    
    if (tenantIdColumnExists.rows[0].exists) {
      console.log('Migrating existing user-tenant relationships...');
      
      // Get users with tenant_id
      const usersWithTenantId = await db.execute(sql`
        SELECT id, tenant_id FROM users WHERE tenant_id IS NOT NULL;
      `);
      
      console.log(`Found ${usersWithTenantId.rows.length} users with tenant_id`);
      
      // Migrate data to user_tenants table
      for (const user of usersWithTenantId.rows) {
        const userId = user.id;
        const tenantId = user.tenant_id;
        
        // Check if relationship already exists
        const existingRelation = await db
          .select()
          .from(userTenants)
          .where(
            eq(userTenants.userId, userId) && 
            eq(userTenants.tenantId, tenantId)
          );
        
        if (existingRelation.length === 0) {
          console.log(`Adding user ${userId} to tenant ${tenantId} as primary`);
          
          await db.insert(userTenants).values({
            userId,
            tenantId,
            isPrimary: true
          });
        }
      }
      
      console.log('Migration of user-tenant relationships complete');
      
      // Ask if we should drop the tenant_id column
      const readline = require('readline').createInterface({
        input: process.stdin,
        output: process.stdout
      });
      
      readline.question('Do you want to drop the tenant_id column from users table? (yes/no): ', async (answer) => {
        if (answer.toLowerCase() === 'yes') {
          console.log('Dropping tenant_id column...');
          
          await db.execute(sql`
            ALTER TABLE users DROP CONSTRAINT IF EXISTS users_tenant_id_tenants_id_fk;
            ALTER TABLE users DROP COLUMN IF EXISTS tenant_id;
          `);
          
          console.log('tenant_id column dropped');
        } else {
          console.log('Keeping tenant_id column');
        }
        
        readline.close();
        console.log('Migration complete!');
        process.exit(0);
      });
    } else {
      console.log('tenant_id column does not exist, migration already completed');
      process.exit(0);
    }
  } catch (error) {
    console.error('Migration failed:', error);
    process.exit(1);
  }
}

main(); 