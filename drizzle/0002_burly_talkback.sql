CREATE TABLE IF NOT EXISTS "oauth_device_codes" (
	"id" serial PRIMARY KEY NOT NULL,
	"device_code" varchar(255) NOT NULL,
	"user_code" varchar(20) NOT NULL,
	"verification_uri" varchar(255) NOT NULL,
	"verification_uri_complete" varchar(512),
	"tenant_id" integer NOT NULL,
	"provider_id" integer NOT NULL,
	"user_id" integer,
	"scope" varchar(255),
	"status" varchar(20) DEFAULT 'pending' NOT NULL,
	"expires_at" timestamp NOT NULL,
	"created_at" timestamp DEFAULT now(),
	"updated_at" timestamp DEFAULT now(),
	CONSTRAINT "oauth_device_codes_device_code_unique" UNIQUE("device_code"),
	CONSTRAINT "oauth_device_codes_user_code_unique" UNIQUE("user_code")
);
--> statement-breakpoint
ALTER TABLE "sso_providers" ADD COLUMN "device_authorization_endpoint" varchar(255);--> statement-breakpoint
ALTER TABLE "sso_providers" ADD COLUMN "revocation_endpoint" varchar(255);--> statement-breakpoint
ALTER TABLE "sso_providers" ADD COLUMN "supported_flows" jsonb DEFAULT '["authorization_code"]';--> statement-breakpoint
DO $$ BEGIN
 ALTER TABLE "oauth_device_codes" ADD CONSTRAINT "oauth_device_codes_tenant_id_tenants_id_fk" FOREIGN KEY ("tenant_id") REFERENCES "tenants"("id") ON DELETE cascade ON UPDATE no action;
EXCEPTION
 WHEN duplicate_object THEN null;
END $$;
--> statement-breakpoint
DO $$ BEGIN
 ALTER TABLE "oauth_device_codes" ADD CONSTRAINT "oauth_device_codes_provider_id_sso_providers_id_fk" FOREIGN KEY ("provider_id") REFERENCES "sso_providers"("id") ON DELETE cascade ON UPDATE no action;
EXCEPTION
 WHEN duplicate_object THEN null;
END $$;
--> statement-breakpoint
DO $$ BEGIN
 ALTER TABLE "oauth_device_codes" ADD CONSTRAINT "oauth_device_codes_user_id_users_id_fk" FOREIGN KEY ("user_id") REFERENCES "users"("id") ON DELETE cascade ON UPDATE no action;
EXCEPTION
 WHEN duplicate_object THEN null;
END $$;
