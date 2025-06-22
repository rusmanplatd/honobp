-- Create user_tenants junction table for many-to-many relationship
CREATE TABLE IF NOT EXISTS "user_tenants" (
  "user_id" integer NOT NULL,
  "tenant_id" integer NOT NULL,
  "is_primary" boolean NOT NULL DEFAULT false,
  "created_at" timestamp DEFAULT now(),
  PRIMARY KEY ("user_id", "tenant_id"),
  CONSTRAINT "user_tenants_user_id_users_id_fk" FOREIGN KEY ("user_id") REFERENCES "users"("id") ON DELETE CASCADE,
  CONSTRAINT "user_tenants_tenant_id_tenants_id_fk" FOREIGN KEY ("tenant_id") REFERENCES "tenants"("id") ON DELETE CASCADE
);

-- Create index for faster lookups
CREATE INDEX "idx_user_tenants_user_id" ON "user_tenants" ("user_id");
CREATE INDEX "idx_user_tenants_tenant_id" ON "user_tenants" ("tenant_id");
CREATE INDEX "idx_user_tenants_is_primary" ON "user_tenants" ("is_primary");

-- Migrate existing data to the junction table
INSERT INTO "user_tenants" ("user_id", "tenant_id", "is_primary")
SELECT "id", "tenant_id", true
FROM "users"
WHERE "tenant_id" IS NOT NULL;

-- Remove tenant_id from users table
ALTER TABLE "users" DROP CONSTRAINT IF EXISTS "users_tenant_id_tenants_id_fk";
ALTER TABLE "users" DROP COLUMN IF EXISTS "tenant_id"; 