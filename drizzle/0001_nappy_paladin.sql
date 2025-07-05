-- Add the id column without NOT NULL constraint first
ALTER TABLE "user_tenants" ADD COLUMN "id" char(26);

-- Generate ULID values for existing records using a simple function
-- We'll use a combination of timestamp and random values to simulate ULID
UPDATE "user_tenants" SET "id" = 
  LPAD(TO_HEX(EXTRACT(EPOCH FROM NOW())::bigint), 10, '0') || 
  LPAD(TO_HEX(FLOOR(RANDOM() * 281474976710656)::bigint), 16, '0')
WHERE "id" IS NULL;

-- Now make the column NOT NULL and set it as PRIMARY KEY
ALTER TABLE "user_tenants" ALTER COLUMN "id" SET NOT NULL;
ALTER TABLE "user_tenants" DROP CONSTRAINT "user_tenants_pkey";
ALTER TABLE "user_tenants" ADD CONSTRAINT "user_tenants_pkey" PRIMARY KEY ("id");

-- Create the unique index for user_id and tenant_id combination
CREATE UNIQUE INDEX "ut_user_tenant_unq" ON "user_tenants" USING btree ("user_id","tenant_id");