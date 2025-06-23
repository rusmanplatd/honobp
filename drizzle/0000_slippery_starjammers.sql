CREATE TABLE "conditional_permissions" (
	"id" char(26) PRIMARY KEY NOT NULL,
	"tenant_id" char(26),
	"role_id" char(26) NOT NULL,
	"permission_id" char(26) NOT NULL,
	"condition" jsonb NOT NULL,
	"description" text,
	"active" boolean DEFAULT true,
	"priority" integer DEFAULT 0,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	"created_by" char(26),
	"updated_by" char(26)
);
--> statement-breakpoint
CREATE TABLE "login_attempts" (
	"id" char(26) PRIMARY KEY NOT NULL,
	"tenant_id" char(26),
	"user_id" char(26) NOT NULL,
	"success" boolean DEFAULT false NOT NULL,
	"ip_address" varchar(45),
	"user_agent" text,
	"geo_country" varchar(2),
	"geo_region" varchar(100),
	"geo_city" varchar(100),
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	"created_by" char(26),
	"updated_by" char(26)
);
--> statement-breakpoint
CREATE TABLE "mfa_settings" (
	"id" char(26) PRIMARY KEY NOT NULL,
	"tenant_id" char(26),
	"user_id" char(26) NOT NULL,
	"enabled" boolean DEFAULT false NOT NULL,
	"required" boolean DEFAULT false NOT NULL,
	"preferred_method" varchar(20),
	"backup_codes" jsonb,
	"remember_device_token" varchar(64),
	"remember_device_expires" timestamp with time zone,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	"created_by" char(26),
	"updated_by" char(26)
);
--> statement-breakpoint
CREATE TABLE "mfa_verification_codes" (
	"id" char(26) PRIMARY KEY NOT NULL,
	"tenant_id" char(26),
	"user_id" char(26) NOT NULL,
	"code" text NOT NULL,
	"method" text NOT NULL,
	"expires_at" timestamp with time zone NOT NULL,
	"is_used" boolean DEFAULT false NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	"created_by" char(26),
	"updated_by" char(26)
);
--> statement-breakpoint
CREATE TABLE "notification_channels" (
	"id" char(26) PRIMARY KEY NOT NULL,
	"tenant_id" char(26),
	"user_id" char(26) NOT NULL,
	"channel" varchar(50) NOT NULL,
	"enabled" boolean DEFAULT true,
	"configuration" jsonb DEFAULT '{}',
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	"created_by" char(26),
	"updated_by" char(26)
);
--> statement-breakpoint
CREATE TABLE "notification_deliveries" (
	"id" char(26) PRIMARY KEY NOT NULL,
	"tenant_id" char(26),
	"notification_id" char(26) NOT NULL,
	"channel" varchar(50) NOT NULL,
	"status" varchar(20) DEFAULT 'pending' NOT NULL,
	"error" text,
	"sent_at" timestamp,
	"delivered_at" timestamp,
	"user_id" char(26),
	"external_id" char(255),
	"provider" varchar(50),
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	"created_by" char(26),
	"updated_by" char(26)
);
--> statement-breakpoint
CREATE TABLE "notification_preferences" (
	"id" char(26) PRIMARY KEY NOT NULL,
	"tenant_id" char(26),
	"user_id" char(26) NOT NULL,
	"category" varchar(100) NOT NULL,
	"channels" jsonb DEFAULT '[]',
	"enabled" boolean DEFAULT true,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	"created_by" char(26),
	"updated_by" char(26)
);
--> statement-breakpoint
CREATE TABLE "notification_templates" (
	"id" char(26) PRIMARY KEY NOT NULL,
	"tenant_id" char(26),
	"name" varchar(100) NOT NULL,
	"description" text,
	"type" varchar(50) NOT NULL,
	"subject" varchar(255),
	"content" text NOT NULL,
	"variables" jsonb DEFAULT '[]',
	"is_system" boolean DEFAULT false,
	"active" boolean DEFAULT true,
	"category" varchar(100),
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	"created_by" char(26),
	"updated_by" char(26)
);
--> statement-breakpoint
CREATE TABLE "notification_websocket_devices" (
	"id" char(26) PRIMARY KEY NOT NULL,
	"tenant_id" char(26),
	"user_id" char(26) NOT NULL,
	"device_token" varchar(255) NOT NULL,
	"device_name" varchar(255),
	"device_type" varchar(50),
	"last_active_at" timestamp,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	"created_by" char(26),
	"updated_by" char(26),
	CONSTRAINT "notification_websocket_devices_device_token_unique" UNIQUE("device_token")
);
--> statement-breakpoint
CREATE TABLE "notifications" (
	"id" char(26) PRIMARY KEY NOT NULL,
	"tenant_id" char(26),
	"user_id" char(26) NOT NULL,
	"template_id" char(26),
	"title" varchar(255) NOT NULL,
	"content" text NOT NULL,
	"message" text,
	"type" varchar(50) NOT NULL,
	"status" varchar(20) DEFAULT 'unread' NOT NULL,
	"is_read" boolean DEFAULT false NOT NULL,
	"metadata" jsonb DEFAULT '{}',
	"data" jsonb DEFAULT '{}',
	"read_at" timestamp,
	"expires_at" timestamp,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	"created_by" char(26),
	"updated_by" char(26)
);
--> statement-breakpoint
CREATE TABLE "oauth_device_codes" (
	"id" char(26) PRIMARY KEY NOT NULL,
	"tenant_id" char(26) NOT NULL,
	"device_code" varchar(255) NOT NULL,
	"user_code" varchar(20) NOT NULL,
	"verification_uri" varchar(255) NOT NULL,
	"verification_uri_complete" varchar(512),
	"provider_id" char(26) NOT NULL,
	"user_id" char(26),
	"scope" varchar(255),
	"status" varchar(20) DEFAULT 'pending' NOT NULL,
	"expires_at" timestamp with time zone NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	"created_by" char(26),
	"updated_by" char(26),
	CONSTRAINT "oauth_device_codes_device_code_unique" UNIQUE("device_code"),
	CONSTRAINT "oauth_device_codes_user_code_unique" UNIQUE("user_code")
);
--> statement-breakpoint
CREATE TABLE "oauth_states" (
	"id" char(26) PRIMARY KEY NOT NULL,
	"tenant_id" char(26) NOT NULL,
	"state" varchar(255) NOT NULL,
	"provider_id" char(26) NOT NULL,
	"redirect_url" text,
	"code_verifier" varchar(255),
	"nonce" varchar(255),
	"expires_at" timestamp with time zone NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	"created_by" char(26),
	"updated_by" char(26),
	CONSTRAINT "oauth_states_state_unique" UNIQUE("state")
);
--> statement-breakpoint
CREATE TABLE "password_reset_tokens" (
	"id" char(26) PRIMARY KEY NOT NULL,
	"tenant_id" char(26),
	"user_id" char(26) NOT NULL,
	"token" varchar(255) NOT NULL,
	"expires_at" timestamp with time zone NOT NULL,
	"used" boolean DEFAULT false,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	"created_by" char(26),
	"updated_by" char(26)
);
--> statement-breakpoint
CREATE TABLE "permission_audit_log" (
	"id" char(26) PRIMARY KEY NOT NULL,
	"tenant_id" char(26),
	"user_id" char(26),
	"action" varchar(50) NOT NULL,
	"permission_name" varchar(100),
	"role_name" varchar(100),
	"resource_id" char(100),
	"resource_type" varchar(100),
	"success" boolean NOT NULL,
	"context" jsonb,
	"timestamp" timestamp DEFAULT now(),
	"ip_address" varchar(50),
	"user_agent" varchar(255),
	"permission_id" char(26),
	"role_id" char(26),
	"target_user_id" char(26),
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	"created_by" char(26),
	"updated_by" char(26)
);
--> statement-breakpoint
CREATE TABLE "permission_group_hierarchy" (
	"tenant_id" char(26),
	"child_group_id" char(26) NOT NULL,
	"parent_group_id" char(26) NOT NULL,
	"granted_at" timestamp with time zone DEFAULT now() NOT NULL,
	"granted_by" char(26),
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	"created_by" char(26),
	"updated_by" char(26),
	CONSTRAINT "permission_group_hierarchy_tenant_id_child_group_id_parent_group_id_pk" PRIMARY KEY("tenant_id","child_group_id","parent_group_id")
);
--> statement-breakpoint
CREATE TABLE "permission_group_mappings" (
	"permission_id" char(26) NOT NULL,
	"group_id" char(26) NOT NULL,
	"order" integer DEFAULT 0,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	"created_by" char(26),
	"updated_by" char(26),
	CONSTRAINT "permission_group_mappings_permission_id_group_id_pk" PRIMARY KEY("permission_id","group_id")
);
--> statement-breakpoint
CREATE TABLE "permission_groups" (
	"id" char(26) PRIMARY KEY NOT NULL,
	"tenant_id" char(26),
	"name" varchar(100) NOT NULL,
	"description" text,
	"parent_id" char(26),
	"order" integer DEFAULT 0,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	"created_by" char(26),
	"updated_by" char(26)
);
--> statement-breakpoint
CREATE TABLE "permission_policies" (
	"id" char(26) PRIMARY KEY NOT NULL,
	"tenant_id" char(26),
	"name" varchar(100) NOT NULL,
	"description" text,
	"active" boolean DEFAULT true,
	"priority" integer DEFAULT 0,
	"rules" jsonb NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	"created_by" char(26),
	"updated_by" char(26)
);
--> statement-breakpoint
CREATE TABLE "permissions" (
	"id" char(26) PRIMARY KEY NOT NULL,
	"tenant_id" char(26),
	"name" varchar(100) NOT NULL,
	"description" text,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	"created_by" char(26),
	"updated_by" char(26)
);
--> statement-breakpoint
CREATE TABLE "refresh_tokens" (
	"id" char(26) PRIMARY KEY NOT NULL,
	"tenant_id" char(26),
	"token" varchar(255) NOT NULL,
	"user_id" char(26) NOT NULL,
	"expires_at" timestamp NOT NULL,
	"is_revoked" boolean DEFAULT false NOT NULL,
	"family" varchar(64) NOT NULL,
	"created_by_ip" char(45),
	"revoked_at" timestamp,
	"revoked_by_ip" varchar(45),
	"replaced_by_token" varchar(255),
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	"created_by" char(26),
	"updated_by" char(26),
	CONSTRAINT "refresh_tokens_token_unique" UNIQUE("token")
);
--> statement-breakpoint
CREATE TABLE "role_inheritance" (
	"tenant_id" char(26),
	"child_role_id" char(26) NOT NULL,
	"parent_role_id" char(26) NOT NULL,
	"granted_at" timestamp with time zone DEFAULT now() NOT NULL,
	"granted_by" char(26),
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	"created_by" char(26),
	"updated_by" char(26),
	CONSTRAINT "role_inheritance_tenant_id_child_role_id_parent_role_id_pk" PRIMARY KEY("tenant_id","child_role_id","parent_role_id")
);
--> statement-breakpoint
CREATE TABLE "role_permissions" (
	"tenant_id" char(26),
	"role_id" char(26) NOT NULL,
	"permission_id" char(26) NOT NULL,
	"granted_at" timestamp with time zone DEFAULT now() NOT NULL,
	"granted_by" char(26),
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	"created_by" char(26),
	"updated_by" char(26),
	CONSTRAINT "role_permissions_tenant_id_role_id_permission_id_pk" PRIMARY KEY("tenant_id","role_id","permission_id")
);
--> statement-breakpoint
CREATE TABLE "role_policy_assignments" (
	"tenant_id" char(26),
	"role_id" char(26) NOT NULL,
	"policy_id" char(26) NOT NULL,
	"granted_at" timestamp with time zone DEFAULT now() NOT NULL,
	"granted_by" char(26),
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	"created_by" char(26),
	"updated_by" char(26),
	CONSTRAINT "role_policy_assignments_tenant_id_role_id_policy_id_pk" PRIMARY KEY("tenant_id","role_id","policy_id")
);
--> statement-breakpoint
CREATE TABLE "role_time_constraints" (
	"id" char(26) PRIMARY KEY NOT NULL,
	"tenant_id" char(26),
	"role_id" char(26) NOT NULL,
	"user_id" char(26),
	"start_time" timestamp,
	"end_time" timestamp,
	"days_of_week" varchar(50),
	"time_of_day_start" varchar(10),
	"time_of_day_end" varchar(10),
	"description" text,
	"active" boolean DEFAULT true,
	"priority" integer DEFAULT 0,
	"timezone" varchar(50) DEFAULT 'UTC',
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	"created_by" char(26),
	"updated_by" char(26)
);
--> statement-breakpoint
CREATE TABLE "roles" (
	"id" char(26) PRIMARY KEY NOT NULL,
	"tenant_id" char(26),
	"name" varchar(100) NOT NULL,
	"description" text,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	"created_by" char(26),
	"updated_by" char(26)
);
--> statement-breakpoint
CREATE TABLE "sms_devices" (
	"id" char(26) PRIMARY KEY NOT NULL,
	"tenant_id" char(26),
	"user_id" char(26) NOT NULL,
	"phone_number" varchar(20) NOT NULL,
	"name" varchar(100),
	"verified" boolean DEFAULT false NOT NULL,
	"last_used" timestamp,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	"created_by" char(26),
	"updated_by" char(26)
);
--> statement-breakpoint
CREATE TABLE "sso_providers" (
	"id" char(26) PRIMARY KEY NOT NULL,
	"tenant_id" char(26) NOT NULL,
	"name" varchar(50) NOT NULL,
	"provider" varchar(50) NOT NULL,
	"client_id" char(255) NOT NULL,
	"client_secret" varchar(255) NOT NULL,
	"config_json" text DEFAULT '{}',
	"active" boolean DEFAULT true,
	"is_oidc" boolean DEFAULT false,
	"issuer_url" varchar(255),
	"discovery_url" varchar(255),
	"authorization_endpoint" varchar(255),
	"token_endpoint" varchar(255),
	"userinfo_endpoint" varchar(255),
	"jwks_uri" varchar(255),
	"end_session_endpoint" varchar(255),
	"device_authorization_endpoint" varchar(255),
	"revocation_endpoint" varchar(255),
	"supported_flows" jsonb DEFAULT '["authorization_code"]',
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	"created_by" char(26),
	"updated_by" char(26)
);
--> statement-breakpoint
CREATE TABLE "tenant_feature_flags" (
	"id" char(26) PRIMARY KEY NOT NULL,
	"tenant_id" char(26) NOT NULL,
	"feature_key" varchar(100) NOT NULL,
	"enabled" boolean DEFAULT true NOT NULL,
	"config" jsonb DEFAULT '{}',
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	"created_by" char(26),
	"updated_by" char(26)
);
--> statement-breakpoint
CREATE TABLE "tenant_role_template_mappings" (
	"id" char(26) PRIMARY KEY NOT NULL,
	"tenant_id" char(26) NOT NULL,
	"template_id" char(26) NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	"created_by" char(26),
	"updated_by" char(26)
);
--> statement-breakpoint
CREATE TABLE "tenant_role_templates" (
	"id" char(26) PRIMARY KEY NOT NULL,
	"tenant_id" char(26),
	"name" varchar(100) NOT NULL,
	"description" text,
	"permissions" jsonb DEFAULT '[]',
	"is_default" boolean DEFAULT false,
	"is_inheritable" boolean DEFAULT false,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	"created_by" char(26),
	"updated_by" char(26)
);
--> statement-breakpoint
CREATE TABLE "tenants" (
	"id" char(26) PRIMARY KEY NOT NULL,
	"name" varchar(255) NOT NULL,
	"domain" varchar(255) NOT NULL,
	"settings" text DEFAULT '{}',
	"status" varchar(50) DEFAULT 'active' NOT NULL,
	"metadata" jsonb DEFAULT '{}'::jsonb,
	"branding" jsonb DEFAULT '{}',
	"usage_quota" integer,
	"usage_count" integer DEFAULT 0,
	"parent_id" char(26),
	"inherit_settings" boolean DEFAULT true,
	"last_activity_at" timestamp with time zone DEFAULT now(),
	"expires_at" timestamp with time zone,
	"tier" varchar(50) DEFAULT 'free',
	"plan" varchar(50),
	"industry" varchar(100),
	"size" varchar(50),
	"region" varchar(100),
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	"created_by" char(26),
	"updated_by" char(26),
	CONSTRAINT "tenants_domain_unique" UNIQUE("domain")
);
--> statement-breakpoint
CREATE TABLE "token_blacklist" (
	"id" char(26) PRIMARY KEY NOT NULL,
	"tenant_id" char(26),
	"jti" varchar(255) NOT NULL,
	"expires_at" timestamp NOT NULL,
	"user_id" char(26),
	"token_type" varchar(20) DEFAULT 'access',
	"reason" varchar(100),
	"revoked_by_ip" varchar(45),
	"issued_at" timestamp,
	"audience" varchar(255),
	"scope" varchar(255),
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	"created_by" char(26),
	"updated_by" char(26),
	CONSTRAINT "token_blacklist_jti_unique" UNIQUE("jti")
);
--> statement-breakpoint
CREATE TABLE "totp_devices" (
	"id" char(26) PRIMARY KEY NOT NULL,
	"tenant_id" char(26),
	"user_id" char(26) NOT NULL,
	"name" varchar(100),
	"secret" varchar(100) NOT NULL,
	"verified" boolean DEFAULT false NOT NULL,
	"last_used" timestamp,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	"created_by" char(26),
	"updated_by" char(26)
);
--> statement-breakpoint
CREATE TABLE "user_permissions" (
	"tenant_id" char(26),
	"user_id" char(26) NOT NULL,
	"permission_id" char(26) NOT NULL,
	"granted_at" timestamp with time zone DEFAULT now() NOT NULL,
	"granted_by" char(26),
	"expires_at" timestamp with time zone,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	"created_by" char(26),
	"updated_by" char(26),
	CONSTRAINT "user_permissions_tenant_id_user_id_permission_id_pk" PRIMARY KEY("tenant_id","user_id","permission_id")
);
--> statement-breakpoint
CREATE TABLE "user_preferences" (
	"id" char(26) PRIMARY KEY NOT NULL,
	"tenant_id" char(26),
	"user_id" char(26) NOT NULL,
	"theme" varchar(50) DEFAULT 'light',
	"language" varchar(10) DEFAULT 'en',
	"timezone" varchar(50) DEFAULT 'UTC',
	"date_format" varchar(20) DEFAULT 'YYYY-MM-DD',
	"time_format" varchar(20) DEFAULT 'HH:mm:ss',
	"default_tenant_id" char(26),
	"notifications" jsonb DEFAULT '{}',
	"accessibility" jsonb DEFAULT '{}',
	"custom_settings" jsonb DEFAULT '{}',
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	"created_by" char(26),
	"updated_by" char(26)
);
--> statement-breakpoint
CREATE TABLE "user_roles" (
	"tenant_id" char(26),
	"user_id" char(26) NOT NULL,
	"role_id" char(26) NOT NULL,
	"granted_at" timestamp with time zone DEFAULT now() NOT NULL,
	"granted_by" char(26),
	"expires_at" timestamp with time zone,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	"created_by" char(26),
	"updated_by" char(26),
	CONSTRAINT "user_roles_tenant_id_user_id_role_id_pk" PRIMARY KEY("tenant_id","user_id","role_id")
);
--> statement-breakpoint
CREATE TABLE "user_tenants" (
	"tenant_id" char(26) NOT NULL,
	"user_id" char(26) NOT NULL,
	"is_primary" boolean DEFAULT false NOT NULL,
	"display_name" varchar(100),
	"description" text,
	"color" varchar(20),
	"icon" varchar(100),
	"order" integer DEFAULT 0,
	"attributes" jsonb DEFAULT '{}'::jsonb,
	"status" varchar(50) DEFAULT 'active' NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	"created_by" char(26),
	"updated_by" char(26),
	CONSTRAINT "user_tenants_tenant_id_user_id_pk" PRIMARY KEY("tenant_id","user_id")
);
--> statement-breakpoint
CREATE TABLE "users" (
	"id" char(26) PRIMARY KEY NOT NULL,
	"name" varchar(100) NOT NULL,
	"email" varchar(255) NOT NULL,
	"password" varchar(255),
	"external_id" char(255),
	"external_provider" varchar(50),
	"email_verified" boolean DEFAULT false NOT NULL,
	"email_verification_token" varchar(64),
	"email_verification_token_expires_at" timestamp with time zone,
	"password_changed_at" timestamp with time zone,
	"password_reset_required" boolean DEFAULT false,
	"failed_login_attempts" integer DEFAULT 0,
	"last_failed_login_at" timestamp with time zone,
	"locked_until" timestamp with time zone,
	"last_login_at" timestamp with time zone,
	"last_active_at" timestamp with time zone,
	"recovery_codes_count" integer DEFAULT 0,
	"active" boolean DEFAULT true NOT NULL,
	"avatar_url" varchar(255),
	"title" varchar(100),
	"bio" text,
	"phone" varchar(50),
	"location" varchar(255),
	"social_links" jsonb DEFAULT '{}',
	"skills" jsonb DEFAULT '[]',
	"last_websocket_connection" timestamp with time zone,
	"preferred_language" varchar(10) DEFAULT 'en',
	"preferred_timezone" varchar(50) DEFAULT 'UTC',
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	"created_by" char(26),
	"updated_by" char(26),
	CONSTRAINT "users_email_unique" UNIQUE("email")
);
--> statement-breakpoint
CREATE TABLE "webauthn_challenges" (
	"id" char(26) PRIMARY KEY NOT NULL,
	"tenant_id" char(26),
	"user_id" char(26),
	"challenge" text NOT NULL,
	"expires_at" timestamp with time zone NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	"created_by" char(26),
	"updated_by" char(26)
);
--> statement-breakpoint
CREATE TABLE "webauthn_credentials" (
	"id" char(26) PRIMARY KEY NOT NULL,
	"tenant_id" char(26),
	"user_id" char(26) NOT NULL,
	"credential_id" text NOT NULL,
	"public_key" text NOT NULL,
	"counter" integer DEFAULT 0 NOT NULL,
	"name" text NOT NULL,
	"transports" jsonb,
	"last_used" timestamp,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	"created_by" char(26),
	"updated_by" char(26),
	CONSTRAINT "webauthn_credentials_credential_id_unique" UNIQUE("credential_id")
);
--> statement-breakpoint
ALTER TABLE "conditional_permissions" ADD CONSTRAINT "conditional_permissions_tenant_id_tenants_id_fk" FOREIGN KEY ("tenant_id") REFERENCES "public"."tenants"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "conditional_permissions" ADD CONSTRAINT "conditional_permissions_role_id_roles_id_fk" FOREIGN KEY ("role_id") REFERENCES "public"."roles"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "conditional_permissions" ADD CONSTRAINT "conditional_permissions_permission_id_permissions_id_fk" FOREIGN KEY ("permission_id") REFERENCES "public"."permissions"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "conditional_permissions" ADD CONSTRAINT "conditional_permissions_created_by_users_id_fk" FOREIGN KEY ("created_by") REFERENCES "public"."users"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "conditional_permissions" ADD CONSTRAINT "conditional_permissions_updated_by_users_id_fk" FOREIGN KEY ("updated_by") REFERENCES "public"."users"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "login_attempts" ADD CONSTRAINT "login_attempts_tenant_id_tenants_id_fk" FOREIGN KEY ("tenant_id") REFERENCES "public"."tenants"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "login_attempts" ADD CONSTRAINT "login_attempts_user_id_users_id_fk" FOREIGN KEY ("user_id") REFERENCES "public"."users"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "login_attempts" ADD CONSTRAINT "login_attempts_created_by_users_id_fk" FOREIGN KEY ("created_by") REFERENCES "public"."users"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "login_attempts" ADD CONSTRAINT "login_attempts_updated_by_users_id_fk" FOREIGN KEY ("updated_by") REFERENCES "public"."users"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "mfa_settings" ADD CONSTRAINT "mfa_settings_tenant_id_tenants_id_fk" FOREIGN KEY ("tenant_id") REFERENCES "public"."tenants"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "mfa_settings" ADD CONSTRAINT "mfa_settings_user_id_users_id_fk" FOREIGN KEY ("user_id") REFERENCES "public"."users"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "mfa_settings" ADD CONSTRAINT "mfa_settings_created_by_users_id_fk" FOREIGN KEY ("created_by") REFERENCES "public"."users"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "mfa_settings" ADD CONSTRAINT "mfa_settings_updated_by_users_id_fk" FOREIGN KEY ("updated_by") REFERENCES "public"."users"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "mfa_verification_codes" ADD CONSTRAINT "mfa_verification_codes_tenant_id_tenants_id_fk" FOREIGN KEY ("tenant_id") REFERENCES "public"."tenants"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "mfa_verification_codes" ADD CONSTRAINT "mfa_verification_codes_user_id_users_id_fk" FOREIGN KEY ("user_id") REFERENCES "public"."users"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "mfa_verification_codes" ADD CONSTRAINT "mfa_verification_codes_created_by_users_id_fk" FOREIGN KEY ("created_by") REFERENCES "public"."users"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "mfa_verification_codes" ADD CONSTRAINT "mfa_verification_codes_updated_by_users_id_fk" FOREIGN KEY ("updated_by") REFERENCES "public"."users"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "notification_channels" ADD CONSTRAINT "notification_channels_tenant_id_tenants_id_fk" FOREIGN KEY ("tenant_id") REFERENCES "public"."tenants"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "notification_channels" ADD CONSTRAINT "notification_channels_user_id_users_id_fk" FOREIGN KEY ("user_id") REFERENCES "public"."users"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "notification_channels" ADD CONSTRAINT "notification_channels_created_by_users_id_fk" FOREIGN KEY ("created_by") REFERENCES "public"."users"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "notification_channels" ADD CONSTRAINT "notification_channels_updated_by_users_id_fk" FOREIGN KEY ("updated_by") REFERENCES "public"."users"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "notification_deliveries" ADD CONSTRAINT "notification_deliveries_tenant_id_tenants_id_fk" FOREIGN KEY ("tenant_id") REFERENCES "public"."tenants"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "notification_deliveries" ADD CONSTRAINT "notification_deliveries_notification_id_notifications_id_fk" FOREIGN KEY ("notification_id") REFERENCES "public"."notifications"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "notification_deliveries" ADD CONSTRAINT "notification_deliveries_user_id_users_id_fk" FOREIGN KEY ("user_id") REFERENCES "public"."users"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "notification_deliveries" ADD CONSTRAINT "notification_deliveries_created_by_users_id_fk" FOREIGN KEY ("created_by") REFERENCES "public"."users"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "notification_deliveries" ADD CONSTRAINT "notification_deliveries_updated_by_users_id_fk" FOREIGN KEY ("updated_by") REFERENCES "public"."users"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "notification_preferences" ADD CONSTRAINT "notification_preferences_tenant_id_tenants_id_fk" FOREIGN KEY ("tenant_id") REFERENCES "public"."tenants"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "notification_preferences" ADD CONSTRAINT "notification_preferences_user_id_users_id_fk" FOREIGN KEY ("user_id") REFERENCES "public"."users"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "notification_preferences" ADD CONSTRAINT "notification_preferences_created_by_users_id_fk" FOREIGN KEY ("created_by") REFERENCES "public"."users"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "notification_preferences" ADD CONSTRAINT "notification_preferences_updated_by_users_id_fk" FOREIGN KEY ("updated_by") REFERENCES "public"."users"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "notification_templates" ADD CONSTRAINT "notification_templates_tenant_id_tenants_id_fk" FOREIGN KEY ("tenant_id") REFERENCES "public"."tenants"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "notification_templates" ADD CONSTRAINT "notification_templates_created_by_users_id_fk" FOREIGN KEY ("created_by") REFERENCES "public"."users"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "notification_templates" ADD CONSTRAINT "notification_templates_updated_by_users_id_fk" FOREIGN KEY ("updated_by") REFERENCES "public"."users"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "notification_websocket_devices" ADD CONSTRAINT "notification_websocket_devices_tenant_id_tenants_id_fk" FOREIGN KEY ("tenant_id") REFERENCES "public"."tenants"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "notification_websocket_devices" ADD CONSTRAINT "notification_websocket_devices_user_id_users_id_fk" FOREIGN KEY ("user_id") REFERENCES "public"."users"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "notification_websocket_devices" ADD CONSTRAINT "notification_websocket_devices_created_by_users_id_fk" FOREIGN KEY ("created_by") REFERENCES "public"."users"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "notification_websocket_devices" ADD CONSTRAINT "notification_websocket_devices_updated_by_users_id_fk" FOREIGN KEY ("updated_by") REFERENCES "public"."users"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "notifications" ADD CONSTRAINT "notifications_tenant_id_tenants_id_fk" FOREIGN KEY ("tenant_id") REFERENCES "public"."tenants"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "notifications" ADD CONSTRAINT "notifications_user_id_users_id_fk" FOREIGN KEY ("user_id") REFERENCES "public"."users"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "notifications" ADD CONSTRAINT "notifications_template_id_notification_templates_id_fk" FOREIGN KEY ("template_id") REFERENCES "public"."notification_templates"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "notifications" ADD CONSTRAINT "notifications_created_by_users_id_fk" FOREIGN KEY ("created_by") REFERENCES "public"."users"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "notifications" ADD CONSTRAINT "notifications_updated_by_users_id_fk" FOREIGN KEY ("updated_by") REFERENCES "public"."users"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "oauth_device_codes" ADD CONSTRAINT "oauth_device_codes_tenant_id_tenants_id_fk" FOREIGN KEY ("tenant_id") REFERENCES "public"."tenants"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "oauth_device_codes" ADD CONSTRAINT "oauth_device_codes_provider_id_sso_providers_id_fk" FOREIGN KEY ("provider_id") REFERENCES "public"."sso_providers"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "oauth_device_codes" ADD CONSTRAINT "oauth_device_codes_user_id_users_id_fk" FOREIGN KEY ("user_id") REFERENCES "public"."users"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "oauth_device_codes" ADD CONSTRAINT "oauth_device_codes_created_by_users_id_fk" FOREIGN KEY ("created_by") REFERENCES "public"."users"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "oauth_device_codes" ADD CONSTRAINT "oauth_device_codes_updated_by_users_id_fk" FOREIGN KEY ("updated_by") REFERENCES "public"."users"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "oauth_states" ADD CONSTRAINT "oauth_states_tenant_id_tenants_id_fk" FOREIGN KEY ("tenant_id") REFERENCES "public"."tenants"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "oauth_states" ADD CONSTRAINT "oauth_states_provider_id_sso_providers_id_fk" FOREIGN KEY ("provider_id") REFERENCES "public"."sso_providers"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "oauth_states" ADD CONSTRAINT "oauth_states_created_by_users_id_fk" FOREIGN KEY ("created_by") REFERENCES "public"."users"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "oauth_states" ADD CONSTRAINT "oauth_states_updated_by_users_id_fk" FOREIGN KEY ("updated_by") REFERENCES "public"."users"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "password_reset_tokens" ADD CONSTRAINT "password_reset_tokens_tenant_id_tenants_id_fk" FOREIGN KEY ("tenant_id") REFERENCES "public"."tenants"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "password_reset_tokens" ADD CONSTRAINT "password_reset_tokens_user_id_users_id_fk" FOREIGN KEY ("user_id") REFERENCES "public"."users"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "password_reset_tokens" ADD CONSTRAINT "password_reset_tokens_created_by_users_id_fk" FOREIGN KEY ("created_by") REFERENCES "public"."users"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "password_reset_tokens" ADD CONSTRAINT "password_reset_tokens_updated_by_users_id_fk" FOREIGN KEY ("updated_by") REFERENCES "public"."users"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "permission_audit_log" ADD CONSTRAINT "permission_audit_log_tenant_id_tenants_id_fk" FOREIGN KEY ("tenant_id") REFERENCES "public"."tenants"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "permission_audit_log" ADD CONSTRAINT "permission_audit_log_user_id_users_id_fk" FOREIGN KEY ("user_id") REFERENCES "public"."users"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "permission_audit_log" ADD CONSTRAINT "permission_audit_log_permission_id_permissions_id_fk" FOREIGN KEY ("permission_id") REFERENCES "public"."permissions"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "permission_audit_log" ADD CONSTRAINT "permission_audit_log_role_id_roles_id_fk" FOREIGN KEY ("role_id") REFERENCES "public"."roles"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "permission_audit_log" ADD CONSTRAINT "permission_audit_log_target_user_id_users_id_fk" FOREIGN KEY ("target_user_id") REFERENCES "public"."users"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "permission_audit_log" ADD CONSTRAINT "permission_audit_log_created_by_users_id_fk" FOREIGN KEY ("created_by") REFERENCES "public"."users"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "permission_audit_log" ADD CONSTRAINT "permission_audit_log_updated_by_users_id_fk" FOREIGN KEY ("updated_by") REFERENCES "public"."users"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "permission_group_hierarchy" ADD CONSTRAINT "permission_group_hierarchy_tenant_id_tenants_id_fk" FOREIGN KEY ("tenant_id") REFERENCES "public"."tenants"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "permission_group_hierarchy" ADD CONSTRAINT "permission_group_hierarchy_child_group_id_permission_groups_id_fk" FOREIGN KEY ("child_group_id") REFERENCES "public"."permission_groups"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "permission_group_hierarchy" ADD CONSTRAINT "permission_group_hierarchy_parent_group_id_permission_groups_id_fk" FOREIGN KEY ("parent_group_id") REFERENCES "public"."permission_groups"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "permission_group_hierarchy" ADD CONSTRAINT "permission_group_hierarchy_granted_by_users_id_fk" FOREIGN KEY ("granted_by") REFERENCES "public"."users"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "permission_group_hierarchy" ADD CONSTRAINT "permission_group_hierarchy_created_by_users_id_fk" FOREIGN KEY ("created_by") REFERENCES "public"."users"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "permission_group_hierarchy" ADD CONSTRAINT "permission_group_hierarchy_updated_by_users_id_fk" FOREIGN KEY ("updated_by") REFERENCES "public"."users"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "permission_group_mappings" ADD CONSTRAINT "permission_group_mappings_permission_id_permissions_id_fk" FOREIGN KEY ("permission_id") REFERENCES "public"."permissions"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "permission_group_mappings" ADD CONSTRAINT "permission_group_mappings_group_id_permission_groups_id_fk" FOREIGN KEY ("group_id") REFERENCES "public"."permission_groups"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "permission_group_mappings" ADD CONSTRAINT "permission_group_mappings_created_by_users_id_fk" FOREIGN KEY ("created_by") REFERENCES "public"."users"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "permission_group_mappings" ADD CONSTRAINT "permission_group_mappings_updated_by_users_id_fk" FOREIGN KEY ("updated_by") REFERENCES "public"."users"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "permission_groups" ADD CONSTRAINT "permission_groups_tenant_id_tenants_id_fk" FOREIGN KEY ("tenant_id") REFERENCES "public"."tenants"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "permission_groups" ADD CONSTRAINT "permission_groups_created_by_users_id_fk" FOREIGN KEY ("created_by") REFERENCES "public"."users"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "permission_groups" ADD CONSTRAINT "permission_groups_updated_by_users_id_fk" FOREIGN KEY ("updated_by") REFERENCES "public"."users"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "permission_policies" ADD CONSTRAINT "permission_policies_tenant_id_tenants_id_fk" FOREIGN KEY ("tenant_id") REFERENCES "public"."tenants"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "permission_policies" ADD CONSTRAINT "permission_policies_created_by_users_id_fk" FOREIGN KEY ("created_by") REFERENCES "public"."users"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "permission_policies" ADD CONSTRAINT "permission_policies_updated_by_users_id_fk" FOREIGN KEY ("updated_by") REFERENCES "public"."users"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "permissions" ADD CONSTRAINT "permissions_tenant_id_tenants_id_fk" FOREIGN KEY ("tenant_id") REFERENCES "public"."tenants"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "permissions" ADD CONSTRAINT "permissions_created_by_users_id_fk" FOREIGN KEY ("created_by") REFERENCES "public"."users"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "permissions" ADD CONSTRAINT "permissions_updated_by_users_id_fk" FOREIGN KEY ("updated_by") REFERENCES "public"."users"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "refresh_tokens" ADD CONSTRAINT "refresh_tokens_tenant_id_tenants_id_fk" FOREIGN KEY ("tenant_id") REFERENCES "public"."tenants"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "refresh_tokens" ADD CONSTRAINT "refresh_tokens_user_id_users_id_fk" FOREIGN KEY ("user_id") REFERENCES "public"."users"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "refresh_tokens" ADD CONSTRAINT "refresh_tokens_created_by_users_id_fk" FOREIGN KEY ("created_by") REFERENCES "public"."users"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "refresh_tokens" ADD CONSTRAINT "refresh_tokens_updated_by_users_id_fk" FOREIGN KEY ("updated_by") REFERENCES "public"."users"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "role_inheritance" ADD CONSTRAINT "role_inheritance_tenant_id_tenants_id_fk" FOREIGN KEY ("tenant_id") REFERENCES "public"."tenants"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "role_inheritance" ADD CONSTRAINT "role_inheritance_child_role_id_roles_id_fk" FOREIGN KEY ("child_role_id") REFERENCES "public"."roles"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "role_inheritance" ADD CONSTRAINT "role_inheritance_parent_role_id_roles_id_fk" FOREIGN KEY ("parent_role_id") REFERENCES "public"."roles"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "role_inheritance" ADD CONSTRAINT "role_inheritance_granted_by_users_id_fk" FOREIGN KEY ("granted_by") REFERENCES "public"."users"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "role_inheritance" ADD CONSTRAINT "role_inheritance_created_by_users_id_fk" FOREIGN KEY ("created_by") REFERENCES "public"."users"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "role_inheritance" ADD CONSTRAINT "role_inheritance_updated_by_users_id_fk" FOREIGN KEY ("updated_by") REFERENCES "public"."users"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "role_permissions" ADD CONSTRAINT "role_permissions_tenant_id_tenants_id_fk" FOREIGN KEY ("tenant_id") REFERENCES "public"."tenants"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "role_permissions" ADD CONSTRAINT "role_permissions_role_id_roles_id_fk" FOREIGN KEY ("role_id") REFERENCES "public"."roles"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "role_permissions" ADD CONSTRAINT "role_permissions_permission_id_permissions_id_fk" FOREIGN KEY ("permission_id") REFERENCES "public"."permissions"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "role_permissions" ADD CONSTRAINT "role_permissions_granted_by_users_id_fk" FOREIGN KEY ("granted_by") REFERENCES "public"."users"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "role_permissions" ADD CONSTRAINT "role_permissions_created_by_users_id_fk" FOREIGN KEY ("created_by") REFERENCES "public"."users"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "role_permissions" ADD CONSTRAINT "role_permissions_updated_by_users_id_fk" FOREIGN KEY ("updated_by") REFERENCES "public"."users"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "role_policy_assignments" ADD CONSTRAINT "role_policy_assignments_tenant_id_tenants_id_fk" FOREIGN KEY ("tenant_id") REFERENCES "public"."tenants"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "role_policy_assignments" ADD CONSTRAINT "role_policy_assignments_role_id_roles_id_fk" FOREIGN KEY ("role_id") REFERENCES "public"."roles"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "role_policy_assignments" ADD CONSTRAINT "role_policy_assignments_policy_id_permission_policies_id_fk" FOREIGN KEY ("policy_id") REFERENCES "public"."permission_policies"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "role_policy_assignments" ADD CONSTRAINT "role_policy_assignments_granted_by_users_id_fk" FOREIGN KEY ("granted_by") REFERENCES "public"."users"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "role_policy_assignments" ADD CONSTRAINT "role_policy_assignments_created_by_users_id_fk" FOREIGN KEY ("created_by") REFERENCES "public"."users"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "role_policy_assignments" ADD CONSTRAINT "role_policy_assignments_updated_by_users_id_fk" FOREIGN KEY ("updated_by") REFERENCES "public"."users"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "role_time_constraints" ADD CONSTRAINT "role_time_constraints_tenant_id_tenants_id_fk" FOREIGN KEY ("tenant_id") REFERENCES "public"."tenants"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "role_time_constraints" ADD CONSTRAINT "role_time_constraints_role_id_roles_id_fk" FOREIGN KEY ("role_id") REFERENCES "public"."roles"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "role_time_constraints" ADD CONSTRAINT "role_time_constraints_user_id_users_id_fk" FOREIGN KEY ("user_id") REFERENCES "public"."users"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "role_time_constraints" ADD CONSTRAINT "role_time_constraints_created_by_users_id_fk" FOREIGN KEY ("created_by") REFERENCES "public"."users"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "role_time_constraints" ADD CONSTRAINT "role_time_constraints_updated_by_users_id_fk" FOREIGN KEY ("updated_by") REFERENCES "public"."users"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "roles" ADD CONSTRAINT "roles_tenant_id_tenants_id_fk" FOREIGN KEY ("tenant_id") REFERENCES "public"."tenants"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "roles" ADD CONSTRAINT "roles_created_by_users_id_fk" FOREIGN KEY ("created_by") REFERENCES "public"."users"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "roles" ADD CONSTRAINT "roles_updated_by_users_id_fk" FOREIGN KEY ("updated_by") REFERENCES "public"."users"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "sms_devices" ADD CONSTRAINT "sms_devices_tenant_id_tenants_id_fk" FOREIGN KEY ("tenant_id") REFERENCES "public"."tenants"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "sms_devices" ADD CONSTRAINT "sms_devices_user_id_users_id_fk" FOREIGN KEY ("user_id") REFERENCES "public"."users"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "sms_devices" ADD CONSTRAINT "sms_devices_created_by_users_id_fk" FOREIGN KEY ("created_by") REFERENCES "public"."users"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "sms_devices" ADD CONSTRAINT "sms_devices_updated_by_users_id_fk" FOREIGN KEY ("updated_by") REFERENCES "public"."users"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "sso_providers" ADD CONSTRAINT "sso_providers_tenant_id_tenants_id_fk" FOREIGN KEY ("tenant_id") REFERENCES "public"."tenants"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "sso_providers" ADD CONSTRAINT "sso_providers_created_by_users_id_fk" FOREIGN KEY ("created_by") REFERENCES "public"."users"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "sso_providers" ADD CONSTRAINT "sso_providers_updated_by_users_id_fk" FOREIGN KEY ("updated_by") REFERENCES "public"."users"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "tenant_feature_flags" ADD CONSTRAINT "tenant_feature_flags_tenant_id_tenants_id_fk" FOREIGN KEY ("tenant_id") REFERENCES "public"."tenants"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "tenant_feature_flags" ADD CONSTRAINT "tenant_feature_flags_created_by_users_id_fk" FOREIGN KEY ("created_by") REFERENCES "public"."users"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "tenant_feature_flags" ADD CONSTRAINT "tenant_feature_flags_updated_by_users_id_fk" FOREIGN KEY ("updated_by") REFERENCES "public"."users"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "tenant_role_template_mappings" ADD CONSTRAINT "tenant_role_template_mappings_tenant_id_tenants_id_fk" FOREIGN KEY ("tenant_id") REFERENCES "public"."tenants"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "tenant_role_template_mappings" ADD CONSTRAINT "tenant_role_template_mappings_template_id_tenant_role_templates_id_fk" FOREIGN KEY ("template_id") REFERENCES "public"."tenant_role_templates"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "tenant_role_template_mappings" ADD CONSTRAINT "tenant_role_template_mappings_created_by_users_id_fk" FOREIGN KEY ("created_by") REFERENCES "public"."users"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "tenant_role_template_mappings" ADD CONSTRAINT "tenant_role_template_mappings_updated_by_users_id_fk" FOREIGN KEY ("updated_by") REFERENCES "public"."users"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "tenant_role_templates" ADD CONSTRAINT "tenant_role_templates_tenant_id_tenants_id_fk" FOREIGN KEY ("tenant_id") REFERENCES "public"."tenants"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "tenant_role_templates" ADD CONSTRAINT "tenant_role_templates_created_by_users_id_fk" FOREIGN KEY ("created_by") REFERENCES "public"."users"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "tenant_role_templates" ADD CONSTRAINT "tenant_role_templates_updated_by_users_id_fk" FOREIGN KEY ("updated_by") REFERENCES "public"."users"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "token_blacklist" ADD CONSTRAINT "token_blacklist_tenant_id_tenants_id_fk" FOREIGN KEY ("tenant_id") REFERENCES "public"."tenants"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "token_blacklist" ADD CONSTRAINT "token_blacklist_user_id_users_id_fk" FOREIGN KEY ("user_id") REFERENCES "public"."users"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "token_blacklist" ADD CONSTRAINT "token_blacklist_created_by_users_id_fk" FOREIGN KEY ("created_by") REFERENCES "public"."users"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "token_blacklist" ADD CONSTRAINT "token_blacklist_updated_by_users_id_fk" FOREIGN KEY ("updated_by") REFERENCES "public"."users"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "totp_devices" ADD CONSTRAINT "totp_devices_tenant_id_tenants_id_fk" FOREIGN KEY ("tenant_id") REFERENCES "public"."tenants"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "totp_devices" ADD CONSTRAINT "totp_devices_user_id_users_id_fk" FOREIGN KEY ("user_id") REFERENCES "public"."users"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "totp_devices" ADD CONSTRAINT "totp_devices_created_by_users_id_fk" FOREIGN KEY ("created_by") REFERENCES "public"."users"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "totp_devices" ADD CONSTRAINT "totp_devices_updated_by_users_id_fk" FOREIGN KEY ("updated_by") REFERENCES "public"."users"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "user_permissions" ADD CONSTRAINT "user_permissions_tenant_id_tenants_id_fk" FOREIGN KEY ("tenant_id") REFERENCES "public"."tenants"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "user_permissions" ADD CONSTRAINT "user_permissions_user_id_users_id_fk" FOREIGN KEY ("user_id") REFERENCES "public"."users"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "user_permissions" ADD CONSTRAINT "user_permissions_permission_id_permissions_id_fk" FOREIGN KEY ("permission_id") REFERENCES "public"."permissions"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "user_permissions" ADD CONSTRAINT "user_permissions_granted_by_users_id_fk" FOREIGN KEY ("granted_by") REFERENCES "public"."users"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "user_permissions" ADD CONSTRAINT "user_permissions_created_by_users_id_fk" FOREIGN KEY ("created_by") REFERENCES "public"."users"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "user_permissions" ADD CONSTRAINT "user_permissions_updated_by_users_id_fk" FOREIGN KEY ("updated_by") REFERENCES "public"."users"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "user_preferences" ADD CONSTRAINT "user_preferences_tenant_id_tenants_id_fk" FOREIGN KEY ("tenant_id") REFERENCES "public"."tenants"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "user_preferences" ADD CONSTRAINT "user_preferences_user_id_users_id_fk" FOREIGN KEY ("user_id") REFERENCES "public"."users"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "user_preferences" ADD CONSTRAINT "user_preferences_default_tenant_id_tenants_id_fk" FOREIGN KEY ("default_tenant_id") REFERENCES "public"."tenants"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "user_preferences" ADD CONSTRAINT "user_preferences_created_by_users_id_fk" FOREIGN KEY ("created_by") REFERENCES "public"."users"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "user_preferences" ADD CONSTRAINT "user_preferences_updated_by_users_id_fk" FOREIGN KEY ("updated_by") REFERENCES "public"."users"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "user_roles" ADD CONSTRAINT "user_roles_tenant_id_tenants_id_fk" FOREIGN KEY ("tenant_id") REFERENCES "public"."tenants"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "user_roles" ADD CONSTRAINT "user_roles_user_id_users_id_fk" FOREIGN KEY ("user_id") REFERENCES "public"."users"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "user_roles" ADD CONSTRAINT "user_roles_role_id_roles_id_fk" FOREIGN KEY ("role_id") REFERENCES "public"."roles"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "user_roles" ADD CONSTRAINT "user_roles_granted_by_users_id_fk" FOREIGN KEY ("granted_by") REFERENCES "public"."users"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "user_roles" ADD CONSTRAINT "user_roles_created_by_users_id_fk" FOREIGN KEY ("created_by") REFERENCES "public"."users"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "user_roles" ADD CONSTRAINT "user_roles_updated_by_users_id_fk" FOREIGN KEY ("updated_by") REFERENCES "public"."users"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "user_tenants" ADD CONSTRAINT "user_tenants_tenant_id_tenants_id_fk" FOREIGN KEY ("tenant_id") REFERENCES "public"."tenants"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "user_tenants" ADD CONSTRAINT "user_tenants_user_id_users_id_fk" FOREIGN KEY ("user_id") REFERENCES "public"."users"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "user_tenants" ADD CONSTRAINT "user_tenants_created_by_users_id_fk" FOREIGN KEY ("created_by") REFERENCES "public"."users"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "user_tenants" ADD CONSTRAINT "user_tenants_updated_by_users_id_fk" FOREIGN KEY ("updated_by") REFERENCES "public"."users"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "webauthn_challenges" ADD CONSTRAINT "webauthn_challenges_tenant_id_tenants_id_fk" FOREIGN KEY ("tenant_id") REFERENCES "public"."tenants"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "webauthn_challenges" ADD CONSTRAINT "webauthn_challenges_user_id_users_id_fk" FOREIGN KEY ("user_id") REFERENCES "public"."users"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "webauthn_challenges" ADD CONSTRAINT "webauthn_challenges_created_by_users_id_fk" FOREIGN KEY ("created_by") REFERENCES "public"."users"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "webauthn_challenges" ADD CONSTRAINT "webauthn_challenges_updated_by_users_id_fk" FOREIGN KEY ("updated_by") REFERENCES "public"."users"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "webauthn_credentials" ADD CONSTRAINT "webauthn_credentials_tenant_id_tenants_id_fk" FOREIGN KEY ("tenant_id") REFERENCES "public"."tenants"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "webauthn_credentials" ADD CONSTRAINT "webauthn_credentials_user_id_users_id_fk" FOREIGN KEY ("user_id") REFERENCES "public"."users"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "webauthn_credentials" ADD CONSTRAINT "webauthn_credentials_created_by_users_id_fk" FOREIGN KEY ("created_by") REFERENCES "public"."users"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "webauthn_credentials" ADD CONSTRAINT "webauthn_credentials_updated_by_users_id_fk" FOREIGN KEY ("updated_by") REFERENCES "public"."users"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
CREATE INDEX "idx_conditional_permissions_tenant_id" ON "conditional_permissions" USING btree ("tenant_id");--> statement-breakpoint
CREATE INDEX "idx_conditional_permissions_role_id" ON "conditional_permissions" USING btree ("role_id");--> statement-breakpoint
CREATE INDEX "idx_conditional_permissions_permission_id" ON "conditional_permissions" USING btree ("permission_id");--> statement-breakpoint
CREATE UNIQUE INDEX "idx_conditional_permissions_role_permission" ON "conditional_permissions" USING btree ("role_id","permission_id");--> statement-breakpoint
CREATE INDEX "idx_conditional_permissions_active" ON "conditional_permissions" USING btree ("active");--> statement-breakpoint
CREATE INDEX "idx_conditional_permissions_priority" ON "conditional_permissions" USING btree ("priority");--> statement-breakpoint
CREATE INDEX "idx_login_attempts_tenant_id" ON "login_attempts" USING btree ("tenant_id");--> statement-breakpoint
CREATE INDEX "idx_login_attempts_user_id" ON "login_attempts" USING btree ("user_id");--> statement-breakpoint
CREATE INDEX "idx_login_attempts_success" ON "login_attempts" USING btree ("success");--> statement-breakpoint
CREATE INDEX "idx_login_attempts_ip_address" ON "login_attempts" USING btree ("ip_address");--> statement-breakpoint
CREATE INDEX "idx_login_attempts_geo_country" ON "login_attempts" USING btree ("geo_country");--> statement-breakpoint
CREATE INDEX "idx_mfa_settings_tenant_id" ON "mfa_settings" USING btree ("tenant_id");--> statement-breakpoint
CREATE INDEX "idx_mfa_settings_user_id" ON "mfa_settings" USING btree ("user_id");--> statement-breakpoint
CREATE UNIQUE INDEX "idx_mfa_settings_unique_user" ON "mfa_settings" USING btree ("user_id");--> statement-breakpoint
CREATE INDEX "idx_mfa_settings_enabled" ON "mfa_settings" USING btree ("enabled");--> statement-breakpoint
CREATE INDEX "idx_mfa_settings_required" ON "mfa_settings" USING btree ("required");--> statement-breakpoint
CREATE UNIQUE INDEX "idx_mfa_settings_unique_user_tenant" ON "mfa_settings" USING btree ("user_id","tenant_id");--> statement-breakpoint
CREATE INDEX "idx_mfa_verification_codes_tenant_id" ON "mfa_verification_codes" USING btree ("tenant_id");--> statement-breakpoint
CREATE INDEX "idx_mfa_verification_codes_user_id" ON "mfa_verification_codes" USING btree ("user_id");--> statement-breakpoint
CREATE INDEX "idx_mfa_verification_codes_is_used" ON "mfa_verification_codes" USING btree ("is_used");--> statement-breakpoint
CREATE INDEX "idx_mfa_verification_codes_method" ON "mfa_verification_codes" USING btree ("method");--> statement-breakpoint
CREATE INDEX "idx_notification_channels_tenant_id" ON "notification_channels" USING btree ("tenant_id");--> statement-breakpoint
CREATE INDEX "idx_notification_channels_user_id" ON "notification_channels" USING btree ("user_id");--> statement-breakpoint
CREATE INDEX "idx_notification_channels_channel" ON "notification_channels" USING btree ("channel");--> statement-breakpoint
CREATE INDEX "idx_notification_channels_enabled" ON "notification_channels" USING btree ("enabled");--> statement-breakpoint
CREATE UNIQUE INDEX "idx_notification_channels_user_channel" ON "notification_channels" USING btree ("user_id","channel");--> statement-breakpoint
CREATE UNIQUE INDEX "idx_notification_channels_user_channel_tenant" ON "notification_channels" USING btree ("user_id","channel","tenant_id");--> statement-breakpoint
CREATE INDEX "idx_notification_deliveries_tenant_id" ON "notification_deliveries" USING btree ("tenant_id");--> statement-breakpoint
CREATE INDEX "idx_notification_deliveries_notification_id" ON "notification_deliveries" USING btree ("notification_id");--> statement-breakpoint
CREATE INDEX "idx_notification_deliveries_channel" ON "notification_deliveries" USING btree ("channel");--> statement-breakpoint
CREATE INDEX "idx_notification_deliveries_status" ON "notification_deliveries" USING btree ("status");--> statement-breakpoint
CREATE INDEX "idx_notification_deliveries_user_id" ON "notification_deliveries" USING btree ("user_id");--> statement-breakpoint
CREATE INDEX "idx_notification_deliveries_external_id" ON "notification_deliveries" USING btree ("external_id");--> statement-breakpoint
CREATE INDEX "idx_notification_deliveries_provider" ON "notification_deliveries" USING btree ("provider");--> statement-breakpoint
CREATE INDEX "idx_notification_preferences_tenant_id" ON "notification_preferences" USING btree ("tenant_id");--> statement-breakpoint
CREATE INDEX "idx_notification_preferences_user_id" ON "notification_preferences" USING btree ("user_id");--> statement-breakpoint
CREATE INDEX "idx_notification_preferences_category" ON "notification_preferences" USING btree ("category");--> statement-breakpoint
CREATE INDEX "idx_notification_preferences_enabled" ON "notification_preferences" USING btree ("enabled");--> statement-breakpoint
CREATE UNIQUE INDEX "idx_notification_preferences_user_tenant_category" ON "notification_preferences" USING btree ("user_id","tenant_id","category");--> statement-breakpoint
CREATE INDEX "idx_notification_templates_tenant_id" ON "notification_templates" USING btree ("tenant_id");--> statement-breakpoint
CREATE INDEX "idx_notification_templates_name" ON "notification_templates" USING btree ("name");--> statement-breakpoint
CREATE INDEX "idx_notification_templates_type" ON "notification_templates" USING btree ("type");--> statement-breakpoint
CREATE INDEX "idx_notification_templates_is_system" ON "notification_templates" USING btree ("is_system");--> statement-breakpoint
CREATE INDEX "idx_notification_templates_active" ON "notification_templates" USING btree ("active");--> statement-breakpoint
CREATE INDEX "idx_notification_templates_category" ON "notification_templates" USING btree ("category");--> statement-breakpoint
CREATE UNIQUE INDEX "idx_notification_templates_name_tenant" ON "notification_templates" USING btree ("name","tenant_id");--> statement-breakpoint
CREATE INDEX "idx_notification_websocket_devices_tenant_id" ON "notification_websocket_devices" USING btree ("tenant_id");--> statement-breakpoint
CREATE INDEX "idx_notification_websocket_devices_user_id" ON "notification_websocket_devices" USING btree ("user_id");--> statement-breakpoint
CREATE INDEX "idx_notification_websocket_devices_device_type" ON "notification_websocket_devices" USING btree ("device_type");--> statement-breakpoint
CREATE INDEX "idx_notifications_tenant_id" ON "notifications" USING btree ("tenant_id");--> statement-breakpoint
CREATE INDEX "idx_notifications_user_id" ON "notifications" USING btree ("user_id");--> statement-breakpoint
CREATE INDEX "idx_notifications_status" ON "notifications" USING btree ("status");--> statement-breakpoint
CREATE INDEX "idx_notifications_is_read" ON "notifications" USING btree ("is_read");--> statement-breakpoint
CREATE INDEX "idx_notifications_type" ON "notifications" USING btree ("type");--> statement-breakpoint
CREATE INDEX "idx_oauth_device_codes_tenant_id" ON "oauth_device_codes" USING btree ("tenant_id");--> statement-breakpoint
CREATE INDEX "idx_oauth_device_codes_user_id" ON "oauth_device_codes" USING btree ("user_id");--> statement-breakpoint
CREATE INDEX "idx_oauth_device_codes_provider_id" ON "oauth_device_codes" USING btree ("provider_id");--> statement-breakpoint
CREATE INDEX "idx_oauth_device_codes_status" ON "oauth_device_codes" USING btree ("status");--> statement-breakpoint
CREATE INDEX "idx_oauth_device_codes_device_code" ON "oauth_device_codes" USING btree ("device_code");--> statement-breakpoint
CREATE INDEX "idx_oauth_device_codes_user_code" ON "oauth_device_codes" USING btree ("user_code");--> statement-breakpoint
CREATE INDEX "idx_oauth_states_tenant_id" ON "oauth_states" USING btree ("tenant_id");--> statement-breakpoint
CREATE INDEX "idx_oauth_states_provider_id" ON "oauth_states" USING btree ("provider_id");--> statement-breakpoint
CREATE INDEX "idx_oauth_states_state" ON "oauth_states" USING btree ("state");--> statement-breakpoint
CREATE INDEX "idx_password_reset_tokens_tenant_id" ON "password_reset_tokens" USING btree ("tenant_id");--> statement-breakpoint
CREATE INDEX "idx_password_reset_tokens_user_id" ON "password_reset_tokens" USING btree ("user_id");--> statement-breakpoint
CREATE INDEX "idx_password_reset_tokens_token" ON "password_reset_tokens" USING btree ("token");--> statement-breakpoint
CREATE INDEX "idx_password_reset_tokens_used" ON "password_reset_tokens" USING btree ("used");--> statement-breakpoint
CREATE INDEX "idx_permission_audit_log_tenant_id" ON "permission_audit_log" USING btree ("tenant_id");--> statement-breakpoint
CREATE INDEX "idx_permission_audit_log_user_id" ON "permission_audit_log" USING btree ("user_id");--> statement-breakpoint
CREATE INDEX "idx_permission_audit_log_action" ON "permission_audit_log" USING btree ("action");--> statement-breakpoint
CREATE INDEX "idx_permission_audit_log_timestamp" ON "permission_audit_log" USING btree ("timestamp");--> statement-breakpoint
CREATE INDEX "idx_permission_audit_log_success" ON "permission_audit_log" USING btree ("success");--> statement-breakpoint
CREATE INDEX "idx_permission_audit_log_permission_id" ON "permission_audit_log" USING btree ("permission_id");--> statement-breakpoint
CREATE INDEX "idx_permission_audit_log_role_id" ON "permission_audit_log" USING btree ("role_id");--> statement-breakpoint
CREATE INDEX "idx_permission_audit_log_target_user_id" ON "permission_audit_log" USING btree ("target_user_id");--> statement-breakpoint
CREATE INDEX "idx_permission_audit_log_resource_id" ON "permission_audit_log" USING btree ("resource_id");--> statement-breakpoint
CREATE INDEX "idx_permission_audit_log_resource_type" ON "permission_audit_log" USING btree ("resource_type");--> statement-breakpoint
CREATE INDEX "idx_permission_group_hierarchy_child_group_id" ON "permission_group_hierarchy" USING btree ("child_group_id");--> statement-breakpoint
CREATE INDEX "idx_permission_group_hierarchy_parent_group_id" ON "permission_group_hierarchy" USING btree ("parent_group_id");--> statement-breakpoint
CREATE INDEX "idx_permission_group_hierarchy_granted_by" ON "permission_group_hierarchy" USING btree ("granted_by");--> statement-breakpoint
CREATE INDEX "idx_permission_group_mappings_permission_id" ON "permission_group_mappings" USING btree ("permission_id");--> statement-breakpoint
CREATE INDEX "idx_permission_group_mappings_group_id" ON "permission_group_mappings" USING btree ("group_id");--> statement-breakpoint
CREATE INDEX "idx_permission_group_mappings_order" ON "permission_group_mappings" USING btree ("order");--> statement-breakpoint
CREATE INDEX "idx_permission_groups_tenant_id" ON "permission_groups" USING btree ("tenant_id");--> statement-breakpoint
CREATE INDEX "idx_permission_groups_name" ON "permission_groups" USING btree ("name");--> statement-breakpoint
CREATE UNIQUE INDEX "unique_permission_group_name_tenant_id" ON "permission_groups" USING btree ("name","tenant_id");--> statement-breakpoint
CREATE INDEX "idx_permission_groups_parent_id" ON "permission_groups" USING btree ("parent_id");--> statement-breakpoint
CREATE INDEX "idx_permission_groups_order" ON "permission_groups" USING btree ("order");--> statement-breakpoint
CREATE INDEX "idx_permission_policies_tenant_id" ON "permission_policies" USING btree ("tenant_id");--> statement-breakpoint
CREATE INDEX "idx_permission_policies_active" ON "permission_policies" USING btree ("active");--> statement-breakpoint
CREATE UNIQUE INDEX "unique_permission_policy_name_tenant_id" ON "permission_policies" USING btree ("name","tenant_id");--> statement-breakpoint
CREATE INDEX "idx_permission_policies_priority" ON "permission_policies" USING btree ("priority");--> statement-breakpoint
CREATE UNIQUE INDEX "permissions_tenant_id_name_idx" ON "permissions" USING btree ("tenant_id","name");--> statement-breakpoint
CREATE INDEX "idx_refresh_tokens_tenant_id" ON "refresh_tokens" USING btree ("tenant_id");--> statement-breakpoint
CREATE INDEX "idx_refresh_tokens_user_id" ON "refresh_tokens" USING btree ("user_id");--> statement-breakpoint
CREATE INDEX "idx_refresh_tokens_family" ON "refresh_tokens" USING btree ("family");--> statement-breakpoint
CREATE INDEX "idx_refresh_tokens_is_revoked" ON "refresh_tokens" USING btree ("is_revoked");--> statement-breakpoint
CREATE INDEX "idx_refresh_tokens_token" ON "refresh_tokens" USING btree ("token");--> statement-breakpoint
CREATE INDEX "idx_role_inheritance_child_role_id" ON "role_inheritance" USING btree ("child_role_id");--> statement-breakpoint
CREATE INDEX "idx_role_inheritance_parent_role_id" ON "role_inheritance" USING btree ("parent_role_id");--> statement-breakpoint
CREATE INDEX "idx_role_inheritance_granted_by" ON "role_inheritance" USING btree ("granted_by");--> statement-breakpoint
CREATE INDEX "idx_role_permissions_role_id" ON "role_permissions" USING btree ("role_id");--> statement-breakpoint
CREATE INDEX "idx_role_permissions_permission_id" ON "role_permissions" USING btree ("permission_id");--> statement-breakpoint
CREATE INDEX "idx_role_permissions_granted_by" ON "role_permissions" USING btree ("granted_by");--> statement-breakpoint
CREATE INDEX "idx_role_policy_assignments_role_id" ON "role_policy_assignments" USING btree ("role_id");--> statement-breakpoint
CREATE INDEX "idx_role_policy_assignments_policy_id" ON "role_policy_assignments" USING btree ("policy_id");--> statement-breakpoint
CREATE INDEX "idx_role_policy_assignments_tenant_id" ON "role_policy_assignments" USING btree ("tenant_id");--> statement-breakpoint
CREATE INDEX "idx_role_policy_assignments_granted_by" ON "role_policy_assignments" USING btree ("granted_by");--> statement-breakpoint
CREATE INDEX "idx_role_time_constraints_tenant_id" ON "role_time_constraints" USING btree ("tenant_id");--> statement-breakpoint
CREATE INDEX "idx_role_time_constraints_role_id" ON "role_time_constraints" USING btree ("role_id");--> statement-breakpoint
CREATE INDEX "idx_role_time_constraints_user_id" ON "role_time_constraints" USING btree ("user_id");--> statement-breakpoint
CREATE INDEX "idx_role_time_constraints_start_time" ON "role_time_constraints" USING btree ("start_time");--> statement-breakpoint
CREATE INDEX "idx_role_time_constraints_end_time" ON "role_time_constraints" USING btree ("end_time");--> statement-breakpoint
CREATE INDEX "idx_role_time_constraints_active" ON "role_time_constraints" USING btree ("active");--> statement-breakpoint
CREATE INDEX "idx_role_time_constraints_priority" ON "role_time_constraints" USING btree ("priority");--> statement-breakpoint
CREATE INDEX "idx_role_time_constraints_days_of_week" ON "role_time_constraints" USING btree ("days_of_week");--> statement-breakpoint
CREATE INDEX "idx_roles_tenant_id" ON "roles" USING btree ("tenant_id");--> statement-breakpoint
CREATE INDEX "idx_roles_name" ON "roles" USING btree ("name");--> statement-breakpoint
CREATE UNIQUE INDEX "unique_role_name_tenant_id" ON "roles" USING btree ("name","tenant_id");--> statement-breakpoint
CREATE INDEX "idx_sms_devices_tenant_id" ON "sms_devices" USING btree ("tenant_id");--> statement-breakpoint
CREATE INDEX "idx_sms_devices_user_id" ON "sms_devices" USING btree ("user_id");--> statement-breakpoint
CREATE INDEX "idx_sms_devices_phone_number" ON "sms_devices" USING btree ("phone_number");--> statement-breakpoint
CREATE INDEX "idx_sms_devices_verified" ON "sms_devices" USING btree ("verified");--> statement-breakpoint
CREATE INDEX "idx_sms_devices_last_used" ON "sms_devices" USING btree ("last_used");--> statement-breakpoint
CREATE UNIQUE INDEX "idx_sms_devices_unique_user_phone_tenant" ON "sms_devices" USING btree ("user_id","phone_number","tenant_id");--> statement-breakpoint
CREATE INDEX "idx_sso_providers_tenant_id" ON "sso_providers" USING btree ("tenant_id");--> statement-breakpoint
CREATE INDEX "idx_sso_providers_active" ON "sso_providers" USING btree ("active");--> statement-breakpoint
CREATE INDEX "idx_sso_providers_provider" ON "sso_providers" USING btree ("provider");--> statement-breakpoint
CREATE INDEX "idx_sso_providers_name" ON "sso_providers" USING btree ("name");--> statement-breakpoint
CREATE UNIQUE INDEX "idx_sso_providers_name_tenant" ON "sso_providers" USING btree ("name","tenant_id");--> statement-breakpoint
CREATE UNIQUE INDEX "tenant_feature_flags_tenant_id_feature_key_idx" ON "tenant_feature_flags" USING btree ("tenant_id","feature_key");--> statement-breakpoint
CREATE INDEX "idx_tenant_role_template_mappings_tenant_id" ON "tenant_role_template_mappings" USING btree ("tenant_id");--> statement-breakpoint
CREATE INDEX "idx_tenant_role_template_mappings_template_id" ON "tenant_role_template_mappings" USING btree ("template_id");--> statement-breakpoint
CREATE UNIQUE INDEX "idx_tenant_role_template_mappings_tenant_template" ON "tenant_role_template_mappings" USING btree ("tenant_id","template_id");--> statement-breakpoint
CREATE INDEX "idx_tenant_role_templates_tenant_id" ON "tenant_role_templates" USING btree ("tenant_id");--> statement-breakpoint
CREATE INDEX "idx_tenant_role_templates_name" ON "tenant_role_templates" USING btree ("name");--> statement-breakpoint
CREATE INDEX "idx_tenant_role_templates_is_default" ON "tenant_role_templates" USING btree ("is_default");--> statement-breakpoint
CREATE UNIQUE INDEX "idx_tenant_role_templates_name_tenant" ON "tenant_role_templates" USING btree ("name","tenant_id");--> statement-breakpoint
CREATE INDEX "idx_tenants_name" ON "tenants" USING btree ("name");--> statement-breakpoint
CREATE INDEX "idx_tenants_domain" ON "tenants" USING btree ("domain");--> statement-breakpoint
CREATE INDEX "idx_tenants_status" ON "tenants" USING btree ("status");--> statement-breakpoint
CREATE INDEX "idx_tenants_parent_id" ON "tenants" USING btree ("parent_id");--> statement-breakpoint
CREATE INDEX "idx_tenants_tier" ON "tenants" USING btree ("tier");--> statement-breakpoint
CREATE INDEX "idx_tenants_plan" ON "tenants" USING btree ("plan");--> statement-breakpoint
CREATE INDEX "idx_tenants_industry" ON "tenants" USING btree ("industry");--> statement-breakpoint
CREATE INDEX "idx_tenants_region" ON "tenants" USING btree ("region");--> statement-breakpoint
CREATE INDEX "idx_tenants_created_by" ON "tenants" USING btree ("created_by");--> statement-breakpoint
CREATE INDEX "idx_token_blacklist_tenant_id" ON "token_blacklist" USING btree ("tenant_id");--> statement-breakpoint
CREATE INDEX "idx_token_blacklist_jti" ON "token_blacklist" USING btree ("jti");--> statement-breakpoint
CREATE INDEX "idx_token_blacklist_user_id" ON "token_blacklist" USING btree ("user_id");--> statement-breakpoint
CREATE INDEX "idx_token_blacklist_token_type" ON "token_blacklist" USING btree ("token_type");--> statement-breakpoint
CREATE INDEX "idx_token_blacklist_audience" ON "token_blacklist" USING btree ("audience");--> statement-breakpoint
CREATE INDEX "idx_token_blacklist_scope" ON "token_blacklist" USING btree ("scope");--> statement-breakpoint
CREATE INDEX "idx_totp_devices_tenant_id" ON "totp_devices" USING btree ("tenant_id");--> statement-breakpoint
CREATE INDEX "idx_totp_devices_user_id" ON "totp_devices" USING btree ("user_id");--> statement-breakpoint
CREATE INDEX "idx_totp_devices_verified" ON "totp_devices" USING btree ("verified");--> statement-breakpoint
CREATE INDEX "idx_totp_devices_last_used" ON "totp_devices" USING btree ("last_used");--> statement-breakpoint
CREATE UNIQUE INDEX "idx_totp_devices_unique_user_name_tenant" ON "totp_devices" USING btree ("user_id","name","tenant_id");--> statement-breakpoint
CREATE INDEX "idx_user_permissions_user_id" ON "user_permissions" USING btree ("user_id");--> statement-breakpoint
CREATE INDEX "idx_user_permissions_permission_id" ON "user_permissions" USING btree ("permission_id");--> statement-breakpoint
CREATE INDEX "idx_user_permissions_granted_by" ON "user_permissions" USING btree ("granted_by");--> statement-breakpoint
CREATE INDEX "idx_user_preferences_tenant_id" ON "user_preferences" USING btree ("tenant_id");--> statement-breakpoint
CREATE INDEX "idx_user_preferences_user_id" ON "user_preferences" USING btree ("user_id");--> statement-breakpoint
CREATE UNIQUE INDEX "idx_user_preferences_user_tenant" ON "user_preferences" USING btree ("user_id","tenant_id");--> statement-breakpoint
CREATE INDEX "idx_user_preferences_theme" ON "user_preferences" USING btree ("theme");--> statement-breakpoint
CREATE INDEX "idx_user_preferences_language" ON "user_preferences" USING btree ("language");--> statement-breakpoint
CREATE INDEX "idx_user_preferences_timezone" ON "user_preferences" USING btree ("timezone");--> statement-breakpoint
CREATE INDEX "idx_user_preferences_default_tenant_id" ON "user_preferences" USING btree ("default_tenant_id");--> statement-breakpoint
CREATE INDEX "idx_user_roles_user_id" ON "user_roles" USING btree ("user_id");--> statement-breakpoint
CREATE INDEX "idx_user_roles_role_id" ON "user_roles" USING btree ("role_id");--> statement-breakpoint
CREATE INDEX "idx_user_roles_granted_by" ON "user_roles" USING btree ("granted_by");--> statement-breakpoint
CREATE INDEX "idx_user_tenants_is_primary" ON "user_tenants" USING btree ("is_primary");--> statement-breakpoint
CREATE INDEX "idx_users_name" ON "users" USING btree ("name");--> statement-breakpoint
CREATE INDEX "idx_users_email" ON "users" USING btree ("email");--> statement-breakpoint
CREATE INDEX "idx_users_external_id_provider" ON "users" USING btree ("external_id","external_provider");--> statement-breakpoint
CREATE INDEX "idx_users_active" ON "users" USING btree ("active");--> statement-breakpoint
CREATE INDEX "idx_users_email_verification_token" ON "users" USING btree ("email_verification_token");--> statement-breakpoint
CREATE INDEX "idx_users_locked_until" ON "users" USING btree ("locked_until");--> statement-breakpoint
CREATE INDEX "idx_users_phone" ON "users" USING btree ("phone");--> statement-breakpoint
CREATE INDEX "idx_users_location" ON "users" USING btree ("location");--> statement-breakpoint
CREATE INDEX "idx_users_title" ON "users" USING btree ("title");--> statement-breakpoint
CREATE INDEX "idx_users_preferred_language" ON "users" USING btree ("preferred_language");--> statement-breakpoint
CREATE INDEX "idx_users_last_websocket_connection" ON "users" USING btree ("last_websocket_connection");--> statement-breakpoint
CREATE INDEX "idx_webauthn_challenges_tenant_id" ON "webauthn_challenges" USING btree ("tenant_id");--> statement-breakpoint
CREATE INDEX "idx_webauthn_challenges_user_id" ON "webauthn_challenges" USING btree ("user_id");--> statement-breakpoint
CREATE INDEX "idx_webauthn_challenges_challenge" ON "webauthn_challenges" USING btree ("challenge");--> statement-breakpoint
CREATE INDEX "idx_webauthn_credentials_tenant_id" ON "webauthn_credentials" USING btree ("tenant_id");--> statement-breakpoint
CREATE INDEX "idx_webauthn_credentials_user_id" ON "webauthn_credentials" USING btree ("user_id");--> statement-breakpoint
CREATE INDEX "idx_webauthn_credentials_credential_id" ON "webauthn_credentials" USING btree ("credential_id");--> statement-breakpoint
CREATE INDEX "idx_webauthn_credentials_last_used" ON "webauthn_credentials" USING btree ("last_used");--> statement-breakpoint
CREATE INDEX "idx_webauthn_credentials_name" ON "webauthn_credentials" USING btree ("name");