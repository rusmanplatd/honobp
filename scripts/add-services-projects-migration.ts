#!/usr/bin/env bun

import { db } from '../src/db';
import { logger } from '../src/utils/observability';

async function runMigration() {
  try {
    logger.info('Starting services and projects migration...');

    // Create services table
    await db.execute(`
      CREATE TABLE IF NOT EXISTS "services" (
        "id" char(26) PRIMARY KEY NOT NULL,
        "tenant_id" char(26) REFERENCES "tenants"("id") ON DELETE CASCADE,
        "name" varchar(100) NOT NULL,
        "description" text,
        "category" varchar(50) NOT NULL,
        "icon" varchar(100),
        "color" varchar(20),
        "status" varchar(50) DEFAULT 'active' NOT NULL,
        "metadata" jsonb DEFAULT '{}',
        "order" integer DEFAULT 0,
        "created_at" timestamp with time zone DEFAULT now() NOT NULL,
        "updated_at" timestamp with time zone DEFAULT now() NOT NULL,
        "created_by" char(26) REFERENCES "users"("id") ON DELETE RESTRICT,
        "updated_by" char(26) REFERENCES "users"("id") ON DELETE RESTRICT
      );
    `);

    // Create indexes for services table
    await db.execute(`
      CREATE INDEX IF NOT EXISTS "idx_services_tenant_id" ON "services" ("tenant_id");
    `);
    await db.execute(`
      CREATE INDEX IF NOT EXISTS "idx_services_name" ON "services" ("name");
    `);
    await db.execute(`
      CREATE INDEX IF NOT EXISTS "idx_services_category" ON "services" ("category");
    `);
    await db.execute(`
      CREATE INDEX IF NOT EXISTS "idx_services_status" ON "services" ("status");
    `);
    await db.execute(`
      CREATE UNIQUE INDEX IF NOT EXISTS "unique_service_name_tenant_id" ON "services" ("name", "tenant_id");
    `);

    // Create projects table
    await db.execute(`
      CREATE TABLE IF NOT EXISTS "projects" (
        "id" char(26) PRIMARY KEY NOT NULL,
        "tenant_id" char(26) REFERENCES "tenants"("id") ON DELETE CASCADE,
        "name" varchar(100) NOT NULL,
        "description" text,
        "image_url" varchar(255),
        "image_alt" varchar(255),
        "status" varchar(50) DEFAULT 'active' NOT NULL,
        "priority" integer DEFAULT 0,
        "start_date" timestamp with time zone,
        "end_date" timestamp with time zone,
        "completed_at" timestamp with time zone,
        "tags" jsonb DEFAULT '[]',
        "metadata" jsonb DEFAULT '{}',
        "created_at" timestamp with time zone DEFAULT now() NOT NULL,
        "updated_at" timestamp with time zone DEFAULT now() NOT NULL,
        "created_by" char(26) REFERENCES "users"("id") ON DELETE RESTRICT,
        "updated_by" char(26) REFERENCES "users"("id") ON DELETE RESTRICT
      );
    `);

    // Create indexes for projects table
    await db.execute(`
      CREATE INDEX IF NOT EXISTS "idx_projects_tenant_id" ON "projects" ("tenant_id");
    `);
    await db.execute(`
      CREATE INDEX IF NOT EXISTS "idx_projects_name" ON "projects" ("name");
    `);
    await db.execute(`
      CREATE INDEX IF NOT EXISTS "idx_projects_status" ON "projects" ("status");
    `);
    await db.execute(`
      CREATE INDEX IF NOT EXISTS "idx_projects_priority" ON "projects" ("priority");
    `);
    await db.execute(`
      CREATE UNIQUE INDEX IF NOT EXISTS "unique_project_name_tenant_id" ON "projects" ("name", "tenant_id");
    `);

    // Create project_services junction table
    await db.execute(`
      CREATE TABLE IF NOT EXISTS "project_services" (
        "project_id" char(26) NOT NULL REFERENCES "projects"("id") ON DELETE CASCADE,
        "service_id" char(26) NOT NULL REFERENCES "services"("id") ON DELETE CASCADE,
        "created_at" timestamp with time zone DEFAULT now() NOT NULL,
        "updated_at" timestamp with time zone DEFAULT now() NOT NULL,
        "created_by" char(26) REFERENCES "users"("id") ON DELETE RESTRICT,
        "updated_by" char(26) REFERENCES "users"("id") ON DELETE RESTRICT,
        PRIMARY KEY ("project_id", "service_id")
      );
    `);

    logger.info('Services and projects tables created successfully');

    // Generate ULID function for PostgreSQL if it doesn't exist
    await db.execute(`
      CREATE OR REPLACE FUNCTION generate_ulid() RETURNS char(26) AS $$
      DECLARE
          timestamp_part bigint;
          random_part text;
          ulid_chars text := '0123456789ABCDEFGHJKMNPQRSTVWXYZ';
          result text := '';
          i integer;
      BEGIN
          -- Get timestamp in milliseconds since Unix epoch
          timestamp_part := extract(epoch from now()) * 1000;
          
          -- Convert timestamp to base32 (10 characters)
          FOR i IN 1..10 LOOP
              result := substr(ulid_chars, (timestamp_part % 32) + 1, 1) || result;
              timestamp_part := timestamp_part / 32;
          END LOOP;
          
          -- Add 16 random characters
          FOR i IN 1..16 LOOP
              result := result || substr(ulid_chars, floor(random() * 32) + 1, 1);
          END LOOP;
          
          RETURN result;
      END;
      $$ LANGUAGE plpgsql;
    `);

    logger.info('Migration completed successfully');
  } catch (error) {
    logger.error('Migration failed', {
      error: error instanceof Error ? error.message : 'Unknown error',
      stack: error instanceof Error ? error.stack : undefined,
    });
    process.exit(1);
  }
}

// Run the migration
runMigration().then(() => {
  logger.info('Migration script completed');
  process.exit(0);
}).catch((error) => {
  logger.error('Migration script failed', { error });
  process.exit(1);
}); 