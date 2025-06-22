ALTER TABLE "notification_preferences" ADD COLUMN "tenant_id" INTEGER REFERENCES "tenants"("id") ON DELETE CASCADE;
ALTER TABLE "user_preferences" ADD COLUMN "tenant_id" INTEGER REFERENCES "tenants"("id") ON DELETE CASCADE;

-- Update schema.ts to include tenantId in the notificationPreferences and userPreferences tables
-- This will be done in a separate edit 