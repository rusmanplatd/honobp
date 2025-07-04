CREATE TABLE "audit_logs" (
	"id" char(26) PRIMARY KEY NOT NULL,
	"tenant_id" char(26),
	"user_id" char(26),
	"action" varchar(100) NOT NULL,
	"resource" varchar(100),
	"resource_id" varchar(100),
	"details" jsonb DEFAULT '{}',
	"ip_address" varchar(45),
	"user_agent" text,
	"timestamp" timestamp with time zone DEFAULT now() NOT NULL,
	"success" boolean DEFAULT true,
	"error_message" text,
	"session_id" varchar(255),
	"request_id" varchar(255),
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	"created_by" char(26),
	"updated_by" char(26)
);
--> statement-breakpoint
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
	"method" varchar(20) NOT NULL,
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
CREATE TABLE "notif_ws_devices" (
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
	"updated_by" char(26)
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
	"updated_by" char(26)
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
	"updated_by" char(26)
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
	CONSTRAINT "permission_group_hierarchy_pkey" PRIMARY KEY("tenant_id","child_group_id","parent_group_id")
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
	CONSTRAINT "permission_group_mappings_pkey" PRIMARY KEY("permission_id","group_id")
);
--> statement-breakpoint
CREATE TABLE "perm_groups" (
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
CREATE TABLE "project_services" (
	"project_id" char(26) NOT NULL,
	"service_id" char(26) NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	"created_by" char(26),
	"updated_by" char(26),
	CONSTRAINT "project_services_pkey" PRIMARY KEY("project_id","service_id")
);
--> statement-breakpoint
CREATE TABLE "projects" (
	"id" char(26) PRIMARY KEY NOT NULL,
	"tenant_id" char(26),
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
	"metadata" jsonb DEFAULT '{}'::jsonb,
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
	"updated_by" char(26)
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
	CONSTRAINT "role_inheritance_pkey" PRIMARY KEY("tenant_id","child_role_id","parent_role_id")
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
	CONSTRAINT "role_permissions_pkey" PRIMARY KEY("tenant_id","role_id","permission_id")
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
	CONSTRAINT "role_policy_assignments_pkey" PRIMARY KEY("tenant_id","role_id","policy_id")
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
CREATE TABLE "services" (
	"id" char(26) PRIMARY KEY NOT NULL,
	"tenant_id" char(26),
	"name" varchar(100) NOT NULL,
	"description" text,
	"category" varchar(50) NOT NULL,
	"icon" varchar(100),
	"color" varchar(20),
	"status" varchar(50) DEFAULT 'active' NOT NULL,
	"metadata" jsonb DEFAULT '{}'::jsonb,
	"order" integer DEFAULT 0,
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
CREATE TABLE "tenant_features" (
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
CREATE TABLE "tenant_role_tmpl_map" (
	"id" char(26) PRIMARY KEY NOT NULL,
	"tenant_id" char(26) NOT NULL,
	"template_id" char(26) NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	"created_by" char(26),
	"updated_by" char(26)
);
--> statement-breakpoint
CREATE TABLE "tenant_role_tmpl" (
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
	"updated_by" char(26)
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
	"updated_by" char(26)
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
CREATE TABLE "user_devices" (
	"id" char(26) PRIMARY KEY NOT NULL,
	"tenant_id" char(26),
	"user_id" char(26) NOT NULL,
	"device_id" varchar(255) NOT NULL,
	"device_name" varchar(255),
	"device_type" varchar(50),
	"browser_name" varchar(100),
	"browser_version" varchar(50),
	"os_name" varchar(100),
	"os_version" varchar(50),
	"is_mobile" boolean DEFAULT false,
	"is_tablet" boolean DEFAULT false,
	"is_desktop" boolean DEFAULT false,
	"screen_resolution" varchar(50),
	"timezone" varchar(50),
	"language" varchar(10),
	"last_seen_at" timestamp with time zone,
	"first_seen_at" timestamp with time zone,
	"ip_address" varchar(45),
	"location" varchar(255),
	"is_trusted" boolean DEFAULT false,
	"is_blocked" boolean DEFAULT false,
	"metadata" jsonb DEFAULT '{}',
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
	CONSTRAINT "user_permissions_pkey" PRIMARY KEY("tenant_id","user_id","permission_id")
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
	CONSTRAINT "user_roles_pkey" PRIMARY KEY("tenant_id","user_id","role_id")
);
--> statement-breakpoint
CREATE TABLE "user_sessions" (
	"id" char(26) PRIMARY KEY NOT NULL,
	"session_id" varchar(255) NOT NULL,
	"tenant_id" char(26),
	"user_id" char(26) NOT NULL,
	"is_active" boolean DEFAULT true NOT NULL,
	"ip_address" varchar(45),
	"user_agent" text,
	"device_id" varchar(255),
	"device_name" varchar(255),
	"device_type" varchar(50),
	"location" varchar(255),
	"last_activity_at" timestamp with time zone,
	"expires_at" timestamp with time zone NOT NULL,
	"metadata" jsonb DEFAULT '{}',
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	"created_by" char(26),
	"updated_by" char(26)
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
	CONSTRAINT "user_tenants_pkey" PRIMARY KEY("tenant_id","user_id")
);
--> statement-breakpoint
CREATE TABLE "users" (
	"id" char(26) PRIMARY KEY NOT NULL,
	"name" varchar(100) NOT NULL,
	"email" varchar(255) NOT NULL,
	"password" varchar(255),
	"ext_id" char(255),
	"ext_provider" varchar(50),
	"email_verified" boolean DEFAULT false NOT NULL,
	"email_verify_token" varchar(64),
	"email_verify_expires" timestamp with time zone,
	"pwd_changed_at" timestamp with time zone,
	"pwd_reset_required" boolean DEFAULT false,
	"failed_logins" integer DEFAULT 0,
	"last_failed_at" timestamp with time zone,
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
	"last_ws_conn" timestamp with time zone,
	"pref_lang" varchar(10) DEFAULT 'en',
	"pref_tz" varchar(50) DEFAULT 'UTC',
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	"created_by" char(26),
	"updated_by" char(26)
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
	"updated_by" char(26)
);
--> statement-breakpoint
ALTER TABLE "audit_logs" ADD CONSTRAINT "audit_logs_tenant_id_tenants_id_fk" FOREIGN KEY ("tenant_id") REFERENCES "public"."tenants"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "audit_logs" ADD CONSTRAINT "audit_logs_user_id_users_id_fk" FOREIGN KEY ("user_id") REFERENCES "public"."users"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "audit_logs" ADD CONSTRAINT "audit_logs_created_by_users_id_fk" FOREIGN KEY ("created_by") REFERENCES "public"."users"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "audit_logs" ADD CONSTRAINT "audit_logs_updated_by_users_id_fk" FOREIGN KEY ("updated_by") REFERENCES "public"."users"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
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
ALTER TABLE "notif_ws_devices" ADD CONSTRAINT "notif_ws_devices_tenant_id_tenants_id_fk" FOREIGN KEY ("tenant_id") REFERENCES "public"."tenants"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "notif_ws_devices" ADD CONSTRAINT "notif_ws_devices_user_id_users_id_fk" FOREIGN KEY ("user_id") REFERENCES "public"."users"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "notif_ws_devices" ADD CONSTRAINT "notif_ws_devices_created_by_users_id_fk" FOREIGN KEY ("created_by") REFERENCES "public"."users"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "notif_ws_devices" ADD CONSTRAINT "notif_ws_devices_updated_by_users_id_fk" FOREIGN KEY ("updated_by") REFERENCES "public"."users"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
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
ALTER TABLE "permission_group_hierarchy" ADD CONSTRAINT "permission_group_hierarchy_child_group_id_perm_groups_id_fk" FOREIGN KEY ("child_group_id") REFERENCES "public"."perm_groups"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "permission_group_hierarchy" ADD CONSTRAINT "permission_group_hierarchy_parent_group_id_perm_groups_id_fk" FOREIGN KEY ("parent_group_id") REFERENCES "public"."perm_groups"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "permission_group_hierarchy" ADD CONSTRAINT "permission_group_hierarchy_granted_by_users_id_fk" FOREIGN KEY ("granted_by") REFERENCES "public"."users"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "permission_group_hierarchy" ADD CONSTRAINT "permission_group_hierarchy_created_by_users_id_fk" FOREIGN KEY ("created_by") REFERENCES "public"."users"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "permission_group_hierarchy" ADD CONSTRAINT "permission_group_hierarchy_updated_by_users_id_fk" FOREIGN KEY ("updated_by") REFERENCES "public"."users"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "permission_group_mappings" ADD CONSTRAINT "permission_group_mappings_permission_id_permissions_id_fk" FOREIGN KEY ("permission_id") REFERENCES "public"."permissions"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "permission_group_mappings" ADD CONSTRAINT "permission_group_mappings_group_id_perm_groups_id_fk" FOREIGN KEY ("group_id") REFERENCES "public"."perm_groups"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "permission_group_mappings" ADD CONSTRAINT "permission_group_mappings_created_by_users_id_fk" FOREIGN KEY ("created_by") REFERENCES "public"."users"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "permission_group_mappings" ADD CONSTRAINT "permission_group_mappings_updated_by_users_id_fk" FOREIGN KEY ("updated_by") REFERENCES "public"."users"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "perm_groups" ADD CONSTRAINT "perm_groups_tenant_id_tenants_id_fk" FOREIGN KEY ("tenant_id") REFERENCES "public"."tenants"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "perm_groups" ADD CONSTRAINT "perm_groups_created_by_users_id_fk" FOREIGN KEY ("created_by") REFERENCES "public"."users"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "perm_groups" ADD CONSTRAINT "perm_groups_updated_by_users_id_fk" FOREIGN KEY ("updated_by") REFERENCES "public"."users"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "permission_policies" ADD CONSTRAINT "permission_policies_tenant_id_tenants_id_fk" FOREIGN KEY ("tenant_id") REFERENCES "public"."tenants"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "permission_policies" ADD CONSTRAINT "permission_policies_created_by_users_id_fk" FOREIGN KEY ("created_by") REFERENCES "public"."users"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "permission_policies" ADD CONSTRAINT "permission_policies_updated_by_users_id_fk" FOREIGN KEY ("updated_by") REFERENCES "public"."users"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "permissions" ADD CONSTRAINT "permissions_tenant_id_tenants_id_fk" FOREIGN KEY ("tenant_id") REFERENCES "public"."tenants"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "permissions" ADD CONSTRAINT "permissions_created_by_users_id_fk" FOREIGN KEY ("created_by") REFERENCES "public"."users"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "permissions" ADD CONSTRAINT "permissions_updated_by_users_id_fk" FOREIGN KEY ("updated_by") REFERENCES "public"."users"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "project_services" ADD CONSTRAINT "project_services_project_id_projects_id_fk" FOREIGN KEY ("project_id") REFERENCES "public"."projects"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "project_services" ADD CONSTRAINT "project_services_service_id_services_id_fk" FOREIGN KEY ("service_id") REFERENCES "public"."services"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "project_services" ADD CONSTRAINT "project_services_created_by_users_id_fk" FOREIGN KEY ("created_by") REFERENCES "public"."users"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "project_services" ADD CONSTRAINT "project_services_updated_by_users_id_fk" FOREIGN KEY ("updated_by") REFERENCES "public"."users"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "projects" ADD CONSTRAINT "projects_tenant_id_tenants_id_fk" FOREIGN KEY ("tenant_id") REFERENCES "public"."tenants"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "projects" ADD CONSTRAINT "projects_created_by_users_id_fk" FOREIGN KEY ("created_by") REFERENCES "public"."users"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "projects" ADD CONSTRAINT "projects_updated_by_users_id_fk" FOREIGN KEY ("updated_by") REFERENCES "public"."users"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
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
ALTER TABLE "services" ADD CONSTRAINT "services_tenant_id_tenants_id_fk" FOREIGN KEY ("tenant_id") REFERENCES "public"."tenants"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "services" ADD CONSTRAINT "services_created_by_users_id_fk" FOREIGN KEY ("created_by") REFERENCES "public"."users"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "services" ADD CONSTRAINT "services_updated_by_users_id_fk" FOREIGN KEY ("updated_by") REFERENCES "public"."users"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "sms_devices" ADD CONSTRAINT "sms_devices_tenant_id_tenants_id_fk" FOREIGN KEY ("tenant_id") REFERENCES "public"."tenants"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "sms_devices" ADD CONSTRAINT "sms_devices_user_id_users_id_fk" FOREIGN KEY ("user_id") REFERENCES "public"."users"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "sms_devices" ADD CONSTRAINT "sms_devices_created_by_users_id_fk" FOREIGN KEY ("created_by") REFERENCES "public"."users"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "sms_devices" ADD CONSTRAINT "sms_devices_updated_by_users_id_fk" FOREIGN KEY ("updated_by") REFERENCES "public"."users"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "sso_providers" ADD CONSTRAINT "sso_providers_tenant_id_tenants_id_fk" FOREIGN KEY ("tenant_id") REFERENCES "public"."tenants"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "sso_providers" ADD CONSTRAINT "sso_providers_created_by_users_id_fk" FOREIGN KEY ("created_by") REFERENCES "public"."users"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "sso_providers" ADD CONSTRAINT "sso_providers_updated_by_users_id_fk" FOREIGN KEY ("updated_by") REFERENCES "public"."users"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "tenant_features" ADD CONSTRAINT "tenant_features_tenant_id_tenants_id_fk" FOREIGN KEY ("tenant_id") REFERENCES "public"."tenants"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "tenant_features" ADD CONSTRAINT "tenant_features_created_by_users_id_fk" FOREIGN KEY ("created_by") REFERENCES "public"."users"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "tenant_features" ADD CONSTRAINT "tenant_features_updated_by_users_id_fk" FOREIGN KEY ("updated_by") REFERENCES "public"."users"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "tenant_role_tmpl_map" ADD CONSTRAINT "tenant_role_tmpl_map_tenant_id_tenants_id_fk" FOREIGN KEY ("tenant_id") REFERENCES "public"."tenants"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "tenant_role_tmpl_map" ADD CONSTRAINT "tenant_role_tmpl_map_template_id_tenant_role_tmpl_id_fk" FOREIGN KEY ("template_id") REFERENCES "public"."tenant_role_tmpl"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "tenant_role_tmpl_map" ADD CONSTRAINT "tenant_role_tmpl_map_created_by_users_id_fk" FOREIGN KEY ("created_by") REFERENCES "public"."users"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "tenant_role_tmpl_map" ADD CONSTRAINT "tenant_role_tmpl_map_updated_by_users_id_fk" FOREIGN KEY ("updated_by") REFERENCES "public"."users"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "tenant_role_tmpl" ADD CONSTRAINT "tenant_role_tmpl_tenant_id_tenants_id_fk" FOREIGN KEY ("tenant_id") REFERENCES "public"."tenants"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "tenant_role_tmpl" ADD CONSTRAINT "tenant_role_tmpl_created_by_users_id_fk" FOREIGN KEY ("created_by") REFERENCES "public"."users"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "tenant_role_tmpl" ADD CONSTRAINT "tenant_role_tmpl_updated_by_users_id_fk" FOREIGN KEY ("updated_by") REFERENCES "public"."users"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "token_blacklist" ADD CONSTRAINT "token_blacklist_tenant_id_tenants_id_fk" FOREIGN KEY ("tenant_id") REFERENCES "public"."tenants"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "token_blacklist" ADD CONSTRAINT "token_blacklist_user_id_users_id_fk" FOREIGN KEY ("user_id") REFERENCES "public"."users"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "token_blacklist" ADD CONSTRAINT "token_blacklist_created_by_users_id_fk" FOREIGN KEY ("created_by") REFERENCES "public"."users"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "token_blacklist" ADD CONSTRAINT "token_blacklist_updated_by_users_id_fk" FOREIGN KEY ("updated_by") REFERENCES "public"."users"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "totp_devices" ADD CONSTRAINT "totp_devices_tenant_id_tenants_id_fk" FOREIGN KEY ("tenant_id") REFERENCES "public"."tenants"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "totp_devices" ADD CONSTRAINT "totp_devices_user_id_users_id_fk" FOREIGN KEY ("user_id") REFERENCES "public"."users"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "totp_devices" ADD CONSTRAINT "totp_devices_created_by_users_id_fk" FOREIGN KEY ("created_by") REFERENCES "public"."users"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "totp_devices" ADD CONSTRAINT "totp_devices_updated_by_users_id_fk" FOREIGN KEY ("updated_by") REFERENCES "public"."users"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "user_devices" ADD CONSTRAINT "user_devices_tenant_id_tenants_id_fk" FOREIGN KEY ("tenant_id") REFERENCES "public"."tenants"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "user_devices" ADD CONSTRAINT "user_devices_user_id_users_id_fk" FOREIGN KEY ("user_id") REFERENCES "public"."users"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "user_devices" ADD CONSTRAINT "user_devices_created_by_users_id_fk" FOREIGN KEY ("created_by") REFERENCES "public"."users"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "user_devices" ADD CONSTRAINT "user_devices_updated_by_users_id_fk" FOREIGN KEY ("updated_by") REFERENCES "public"."users"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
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
ALTER TABLE "user_sessions" ADD CONSTRAINT "user_sessions_tenant_id_tenants_id_fk" FOREIGN KEY ("tenant_id") REFERENCES "public"."tenants"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "user_sessions" ADD CONSTRAINT "user_sessions_user_id_users_id_fk" FOREIGN KEY ("user_id") REFERENCES "public"."users"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "user_sessions" ADD CONSTRAINT "user_sessions_created_by_users_id_fk" FOREIGN KEY ("created_by") REFERENCES "public"."users"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "user_sessions" ADD CONSTRAINT "user_sessions_updated_by_users_id_fk" FOREIGN KEY ("updated_by") REFERENCES "public"."users"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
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
CREATE INDEX "al_tenant_idx" ON "audit_logs" USING btree ("tenant_id");--> statement-breakpoint
CREATE INDEX "al_user_idx" ON "audit_logs" USING btree ("user_id");--> statement-breakpoint
CREATE INDEX "al_action_idx" ON "audit_logs" USING btree ("action");--> statement-breakpoint
CREATE INDEX "al_resource_idx" ON "audit_logs" USING btree ("resource");--> statement-breakpoint
CREATE INDEX "al_resource_id_idx" ON "audit_logs" USING btree ("resource_id");--> statement-breakpoint
CREATE INDEX "al_timestamp_idx" ON "audit_logs" USING btree ("timestamp");--> statement-breakpoint
CREATE INDEX "al_success_idx" ON "audit_logs" USING btree ("success");--> statement-breakpoint
CREATE INDEX "al_session_idx" ON "audit_logs" USING btree ("session_id");--> statement-breakpoint
CREATE INDEX "al_request_idx" ON "audit_logs" USING btree ("request_id");--> statement-breakpoint
CREATE INDEX "cp_tenant_idx" ON "conditional_permissions" USING btree ("tenant_id");--> statement-breakpoint
CREATE INDEX "cp_role_idx" ON "conditional_permissions" USING btree ("role_id");--> statement-breakpoint
CREATE INDEX "cp_perm_idx" ON "conditional_permissions" USING btree ("permission_id");--> statement-breakpoint
CREATE UNIQUE INDEX "cp_role_perm_unq" ON "conditional_permissions" USING btree ("role_id","permission_id");--> statement-breakpoint
CREATE INDEX "cp_active_idx" ON "conditional_permissions" USING btree ("active");--> statement-breakpoint
CREATE INDEX "cp_priority_idx" ON "conditional_permissions" USING btree ("priority");--> statement-breakpoint
CREATE INDEX "la_tenant_idx" ON "login_attempts" USING btree ("tenant_id");--> statement-breakpoint
CREATE INDEX "la_user_idx" ON "login_attempts" USING btree ("user_id");--> statement-breakpoint
CREATE INDEX "la_success_idx" ON "login_attempts" USING btree ("success");--> statement-breakpoint
CREATE INDEX "la_ip_idx" ON "login_attempts" USING btree ("ip_address");--> statement-breakpoint
CREATE INDEX "la_geo_country_idx" ON "login_attempts" USING btree ("geo_country");--> statement-breakpoint
CREATE INDEX "mfa_tenant_idx" ON "mfa_settings" USING btree ("tenant_id");--> statement-breakpoint
CREATE INDEX "mfa_user_idx" ON "mfa_settings" USING btree ("user_id");--> statement-breakpoint
CREATE UNIQUE INDEX "mfa_user_unq" ON "mfa_settings" USING btree ("user_id");--> statement-breakpoint
CREATE INDEX "mfa_enabled_idx" ON "mfa_settings" USING btree ("enabled");--> statement-breakpoint
CREATE INDEX "mfa_required_idx" ON "mfa_settings" USING btree ("required");--> statement-breakpoint
CREATE UNIQUE INDEX "mfa_user_tenant_unq" ON "mfa_settings" USING btree ("user_id","tenant_id");--> statement-breakpoint
CREATE INDEX "mvc_tenant_idx" ON "mfa_verification_codes" USING btree ("tenant_id");--> statement-breakpoint
CREATE INDEX "mvc_user_idx" ON "mfa_verification_codes" USING btree ("user_id");--> statement-breakpoint
CREATE INDEX "mvc_used_idx" ON "mfa_verification_codes" USING btree ("is_used");--> statement-breakpoint
CREATE INDEX "mvc_method_idx" ON "mfa_verification_codes" USING btree ("method");--> statement-breakpoint
CREATE INDEX "nc_tenant_idx" ON "notification_channels" USING btree ("tenant_id");--> statement-breakpoint
CREATE INDEX "nc_user_idx" ON "notification_channels" USING btree ("user_id");--> statement-breakpoint
CREATE INDEX "nc_channel_idx" ON "notification_channels" USING btree ("channel");--> statement-breakpoint
CREATE INDEX "nc_enabled_idx" ON "notification_channels" USING btree ("enabled");--> statement-breakpoint
CREATE UNIQUE INDEX "nc_user_channel_unq" ON "notification_channels" USING btree ("user_id","channel");--> statement-breakpoint
CREATE UNIQUE INDEX "nc_user_channel_tenant_unq" ON "notification_channels" USING btree ("user_id","channel","tenant_id");--> statement-breakpoint
CREATE INDEX "nd_tenant_idx" ON "notification_deliveries" USING btree ("tenant_id");--> statement-breakpoint
CREATE INDEX "nd_notif_idx" ON "notification_deliveries" USING btree ("notification_id");--> statement-breakpoint
CREATE INDEX "nd_channel_idx" ON "notification_deliveries" USING btree ("channel");--> statement-breakpoint
CREATE INDEX "nd_status_idx" ON "notification_deliveries" USING btree ("status");--> statement-breakpoint
CREATE INDEX "nd_user_idx" ON "notification_deliveries" USING btree ("user_id");--> statement-breakpoint
CREATE INDEX "nd_ext_id_idx" ON "notification_deliveries" USING btree ("external_id");--> statement-breakpoint
CREATE INDEX "nd_provider_idx" ON "notification_deliveries" USING btree ("provider");--> statement-breakpoint
CREATE INDEX "np_tenant_idx" ON "notification_preferences" USING btree ("tenant_id");--> statement-breakpoint
CREATE INDEX "np_user_idx" ON "notification_preferences" USING btree ("user_id");--> statement-breakpoint
CREATE INDEX "np_category_idx" ON "notification_preferences" USING btree ("category");--> statement-breakpoint
CREATE INDEX "np_enabled_idx" ON "notification_preferences" USING btree ("enabled");--> statement-breakpoint
CREATE UNIQUE INDEX "np_user_tenant_category_unq" ON "notification_preferences" USING btree ("user_id","tenant_id","category");--> statement-breakpoint
CREATE INDEX "nt_tenant_idx" ON "notification_templates" USING btree ("tenant_id");--> statement-breakpoint
CREATE INDEX "nt_name_idx" ON "notification_templates" USING btree ("name");--> statement-breakpoint
CREATE INDEX "nt_type_idx" ON "notification_templates" USING btree ("type");--> statement-breakpoint
CREATE INDEX "nt_system_idx" ON "notification_templates" USING btree ("is_system");--> statement-breakpoint
CREATE INDEX "nt_active_idx" ON "notification_templates" USING btree ("active");--> statement-breakpoint
CREATE INDEX "nt_category_idx" ON "notification_templates" USING btree ("category");--> statement-breakpoint
CREATE UNIQUE INDEX "nt_name_tenant_unq" ON "notification_templates" USING btree ("name","tenant_id");--> statement-breakpoint
CREATE INDEX "nwd_tenant_idx" ON "notif_ws_devices" USING btree ("tenant_id");--> statement-breakpoint
CREATE INDEX "nwd_user_idx" ON "notif_ws_devices" USING btree ("user_id");--> statement-breakpoint
CREATE UNIQUE INDEX "nwd_device_token_unq" ON "notif_ws_devices" USING btree ("device_token");--> statement-breakpoint
CREATE INDEX "nwd_device_type_idx" ON "notif_ws_devices" USING btree ("device_type");--> statement-breakpoint
CREATE INDEX "notif_tenant_idx" ON "notifications" USING btree ("tenant_id");--> statement-breakpoint
CREATE INDEX "notif_user_idx" ON "notifications" USING btree ("user_id");--> statement-breakpoint
CREATE INDEX "notif_status_idx" ON "notifications" USING btree ("status");--> statement-breakpoint
CREATE INDEX "notif_read_idx" ON "notifications" USING btree ("is_read");--> statement-breakpoint
CREATE INDEX "notif_type_idx" ON "notifications" USING btree ("type");--> statement-breakpoint
CREATE INDEX "odc_tenant_idx" ON "oauth_device_codes" USING btree ("tenant_id");--> statement-breakpoint
CREATE INDEX "odc_user_idx" ON "oauth_device_codes" USING btree ("user_id");--> statement-breakpoint
CREATE INDEX "odc_provider_idx" ON "oauth_device_codes" USING btree ("provider_id");--> statement-breakpoint
CREATE INDEX "odc_status_idx" ON "oauth_device_codes" USING btree ("status");--> statement-breakpoint
CREATE INDEX "odc_device_code_idx" ON "oauth_device_codes" USING btree ("device_code");--> statement-breakpoint
CREATE UNIQUE INDEX "odc_device_code_unq" ON "oauth_device_codes" USING btree ("device_code");--> statement-breakpoint
CREATE INDEX "odc_user_code_idx" ON "oauth_device_codes" USING btree ("user_code");--> statement-breakpoint
CREATE UNIQUE INDEX "odc_user_code_unq" ON "oauth_device_codes" USING btree ("user_code");--> statement-breakpoint
CREATE INDEX "os_tenant_idx" ON "oauth_states" USING btree ("tenant_id");--> statement-breakpoint
CREATE INDEX "os_provider_idx" ON "oauth_states" USING btree ("provider_id");--> statement-breakpoint
CREATE INDEX "os_state_idx" ON "oauth_states" USING btree ("state");--> statement-breakpoint
CREATE UNIQUE INDEX "os_state_unq" ON "oauth_states" USING btree ("state");--> statement-breakpoint
CREATE INDEX "prt_tenant_idx" ON "password_reset_tokens" USING btree ("tenant_id");--> statement-breakpoint
CREATE INDEX "prt_user_idx" ON "password_reset_tokens" USING btree ("user_id");--> statement-breakpoint
CREATE INDEX "prt_token_idx" ON "password_reset_tokens" USING btree ("token");--> statement-breakpoint
CREATE INDEX "prt_used_idx" ON "password_reset_tokens" USING btree ("used");--> statement-breakpoint
CREATE INDEX "pal_tenant_idx" ON "permission_audit_log" USING btree ("tenant_id");--> statement-breakpoint
CREATE INDEX "pal_user_idx" ON "permission_audit_log" USING btree ("user_id");--> statement-breakpoint
CREATE INDEX "pal_action_idx" ON "permission_audit_log" USING btree ("action");--> statement-breakpoint
CREATE INDEX "pal_timestamp_idx" ON "permission_audit_log" USING btree ("timestamp");--> statement-breakpoint
CREATE INDEX "pal_success_idx" ON "permission_audit_log" USING btree ("success");--> statement-breakpoint
CREATE INDEX "pal_perm_idx" ON "permission_audit_log" USING btree ("permission_id");--> statement-breakpoint
CREATE INDEX "pal_role_idx" ON "permission_audit_log" USING btree ("role_id");--> statement-breakpoint
CREATE INDEX "pal_target_user_idx" ON "permission_audit_log" USING btree ("target_user_id");--> statement-breakpoint
CREATE INDEX "pal_resource_id_idx" ON "permission_audit_log" USING btree ("resource_id");--> statement-breakpoint
CREATE INDEX "pal_resource_type_idx" ON "permission_audit_log" USING btree ("resource_type");--> statement-breakpoint
CREATE INDEX "pgh_child_idx" ON "permission_group_hierarchy" USING btree ("child_group_id");--> statement-breakpoint
CREATE INDEX "pgh_parent_idx" ON "permission_group_hierarchy" USING btree ("parent_group_id");--> statement-breakpoint
CREATE INDEX "pgh_granted_by_idx" ON "permission_group_hierarchy" USING btree ("granted_by");--> statement-breakpoint
CREATE INDEX "pgm_perm_idx" ON "permission_group_mappings" USING btree ("permission_id");--> statement-breakpoint
CREATE INDEX "pgm_group_idx" ON "permission_group_mappings" USING btree ("group_id");--> statement-breakpoint
CREATE INDEX "pgm_order_idx" ON "permission_group_mappings" USING btree ("order");--> statement-breakpoint
CREATE INDEX "pg_tenant_idx" ON "perm_groups" USING btree ("tenant_id");--> statement-breakpoint
CREATE INDEX "pg_name_idx" ON "perm_groups" USING btree ("name");--> statement-breakpoint
CREATE UNIQUE INDEX "pg_name_tenant_unq" ON "perm_groups" USING btree ("name","tenant_id");--> statement-breakpoint
CREATE INDEX "pg_parent_idx" ON "perm_groups" USING btree ("parent_id");--> statement-breakpoint
CREATE INDEX "pg_order_idx" ON "perm_groups" USING btree ("order");--> statement-breakpoint
CREATE INDEX "pp_tenant_idx" ON "permission_policies" USING btree ("tenant_id");--> statement-breakpoint
CREATE INDEX "pp_active_idx" ON "permission_policies" USING btree ("active");--> statement-breakpoint
CREATE UNIQUE INDEX "pp_name_tenant_unq" ON "permission_policies" USING btree ("name","tenant_id");--> statement-breakpoint
CREATE INDEX "pp_priority_idx" ON "permission_policies" USING btree ("priority");--> statement-breakpoint
CREATE UNIQUE INDEX "perm_tenant_name_unq" ON "permissions" USING btree ("tenant_id","name");--> statement-breakpoint
CREATE INDEX "proj_tenant_idx" ON "projects" USING btree ("tenant_id");--> statement-breakpoint
CREATE INDEX "proj_name_idx" ON "projects" USING btree ("name");--> statement-breakpoint
CREATE INDEX "proj_status_idx" ON "projects" USING btree ("status");--> statement-breakpoint
CREATE INDEX "proj_priority_idx" ON "projects" USING btree ("priority");--> statement-breakpoint
CREATE UNIQUE INDEX "proj_name_tenant_unq" ON "projects" USING btree ("name","tenant_id");--> statement-breakpoint
CREATE INDEX "rt_tenant_idx" ON "refresh_tokens" USING btree ("tenant_id");--> statement-breakpoint
CREATE INDEX "rt_user_idx" ON "refresh_tokens" USING btree ("user_id");--> statement-breakpoint
CREATE INDEX "rt_family_idx" ON "refresh_tokens" USING btree ("family");--> statement-breakpoint
CREATE INDEX "rt_revoked_idx" ON "refresh_tokens" USING btree ("is_revoked");--> statement-breakpoint
CREATE INDEX "rt_token_idx" ON "refresh_tokens" USING btree ("token");--> statement-breakpoint
CREATE UNIQUE INDEX "rt_token_unq" ON "refresh_tokens" USING btree ("token");--> statement-breakpoint
CREATE INDEX "ri_child_idx" ON "role_inheritance" USING btree ("child_role_id");--> statement-breakpoint
CREATE INDEX "ri_parent_idx" ON "role_inheritance" USING btree ("parent_role_id");--> statement-breakpoint
CREATE INDEX "ri_granted_by_idx" ON "role_inheritance" USING btree ("granted_by");--> statement-breakpoint
CREATE INDEX "rp_role_idx" ON "role_permissions" USING btree ("role_id");--> statement-breakpoint
CREATE INDEX "rp_perm_idx" ON "role_permissions" USING btree ("permission_id");--> statement-breakpoint
CREATE INDEX "rp_granted_by_idx" ON "role_permissions" USING btree ("granted_by");--> statement-breakpoint
CREATE INDEX "rpa_role_idx" ON "role_policy_assignments" USING btree ("role_id");--> statement-breakpoint
CREATE INDEX "rpa_policy_idx" ON "role_policy_assignments" USING btree ("policy_id");--> statement-breakpoint
CREATE INDEX "rpa_tenant_idx" ON "role_policy_assignments" USING btree ("tenant_id");--> statement-breakpoint
CREATE INDEX "rpa_granted_by_idx" ON "role_policy_assignments" USING btree ("granted_by");--> statement-breakpoint
CREATE INDEX "rtc_tenant_idx" ON "role_time_constraints" USING btree ("tenant_id");--> statement-breakpoint
CREATE INDEX "rtc_role_idx" ON "role_time_constraints" USING btree ("role_id");--> statement-breakpoint
CREATE INDEX "rtc_user_idx" ON "role_time_constraints" USING btree ("user_id");--> statement-breakpoint
CREATE INDEX "rtc_start_time_idx" ON "role_time_constraints" USING btree ("start_time");--> statement-breakpoint
CREATE INDEX "rtc_end_time_idx" ON "role_time_constraints" USING btree ("end_time");--> statement-breakpoint
CREATE INDEX "rtc_active_idx" ON "role_time_constraints" USING btree ("active");--> statement-breakpoint
CREATE INDEX "rtc_priority_idx" ON "role_time_constraints" USING btree ("priority");--> statement-breakpoint
CREATE INDEX "rtc_days_of_week_idx" ON "role_time_constraints" USING btree ("days_of_week");--> statement-breakpoint
CREATE INDEX "role_tenant_idx" ON "roles" USING btree ("tenant_id");--> statement-breakpoint
CREATE INDEX "role_name_idx" ON "roles" USING btree ("name");--> statement-breakpoint
CREATE UNIQUE INDEX "role_name_tenant_unq" ON "roles" USING btree ("name","tenant_id");--> statement-breakpoint
CREATE INDEX "svc_tenant_idx" ON "services" USING btree ("tenant_id");--> statement-breakpoint
CREATE INDEX "svc_name_idx" ON "services" USING btree ("name");--> statement-breakpoint
CREATE INDEX "svc_category_idx" ON "services" USING btree ("category");--> statement-breakpoint
CREATE INDEX "svc_status_idx" ON "services" USING btree ("status");--> statement-breakpoint
CREATE UNIQUE INDEX "svc_name_tenant_unq" ON "services" USING btree ("name","tenant_id");--> statement-breakpoint
CREATE INDEX "sms_tenant_idx" ON "sms_devices" USING btree ("tenant_id");--> statement-breakpoint
CREATE INDEX "sms_user_idx" ON "sms_devices" USING btree ("user_id");--> statement-breakpoint
CREATE INDEX "sms_phone_idx" ON "sms_devices" USING btree ("phone_number");--> statement-breakpoint
CREATE INDEX "sms_verified_idx" ON "sms_devices" USING btree ("verified");--> statement-breakpoint
CREATE INDEX "sms_last_used_idx" ON "sms_devices" USING btree ("last_used");--> statement-breakpoint
CREATE UNIQUE INDEX "sms_user_phone_tenant_unq" ON "sms_devices" USING btree ("user_id","phone_number","tenant_id");--> statement-breakpoint
CREATE INDEX "sso_tenant_idx" ON "sso_providers" USING btree ("tenant_id");--> statement-breakpoint
CREATE INDEX "sso_active_idx" ON "sso_providers" USING btree ("active");--> statement-breakpoint
CREATE INDEX "sso_provider_idx" ON "sso_providers" USING btree ("provider");--> statement-breakpoint
CREATE INDEX "sso_name_idx" ON "sso_providers" USING btree ("name");--> statement-breakpoint
CREATE UNIQUE INDEX "sso_name_tenant_unq" ON "sso_providers" USING btree ("name","tenant_id");--> statement-breakpoint
CREATE UNIQUE INDEX "tf_tenant_feature_unq" ON "tenant_features" USING btree ("tenant_id","feature_key");--> statement-breakpoint
CREATE INDEX "trtm_tenant_idx" ON "tenant_role_tmpl_map" USING btree ("tenant_id");--> statement-breakpoint
CREATE INDEX "trtm_template_idx" ON "tenant_role_tmpl_map" USING btree ("template_id");--> statement-breakpoint
CREATE UNIQUE INDEX "trtm_tenant_template_unq" ON "tenant_role_tmpl_map" USING btree ("tenant_id","template_id");--> statement-breakpoint
CREATE INDEX "trt_tenant_idx" ON "tenant_role_tmpl" USING btree ("tenant_id");--> statement-breakpoint
CREATE INDEX "trt_name_idx" ON "tenant_role_tmpl" USING btree ("name");--> statement-breakpoint
CREATE INDEX "trt_default_idx" ON "tenant_role_tmpl" USING btree ("is_default");--> statement-breakpoint
CREATE UNIQUE INDEX "trt_name_tenant_unq" ON "tenant_role_tmpl" USING btree ("name","tenant_id");--> statement-breakpoint
CREATE INDEX "tn_name_idx" ON "tenants" USING btree ("name");--> statement-breakpoint
CREATE INDEX "tn_domain_idx" ON "tenants" USING btree ("domain");--> statement-breakpoint
CREATE UNIQUE INDEX "tn_domain_unq" ON "tenants" USING btree ("domain");--> statement-breakpoint
CREATE INDEX "tn_status_idx" ON "tenants" USING btree ("status");--> statement-breakpoint
CREATE INDEX "tn_parent_idx" ON "tenants" USING btree ("parent_id");--> statement-breakpoint
CREATE INDEX "tn_tier_idx" ON "tenants" USING btree ("tier");--> statement-breakpoint
CREATE INDEX "tn_plan_idx" ON "tenants" USING btree ("plan");--> statement-breakpoint
CREATE INDEX "tn_industry_idx" ON "tenants" USING btree ("industry");--> statement-breakpoint
CREATE INDEX "tn_region_idx" ON "tenants" USING btree ("region");--> statement-breakpoint
CREATE INDEX "tn_created_by_idx" ON "tenants" USING btree ("created_by");--> statement-breakpoint
CREATE INDEX "tb_tenant_idx" ON "token_blacklist" USING btree ("tenant_id");--> statement-breakpoint
CREATE INDEX "tb_jti_idx" ON "token_blacklist" USING btree ("jti");--> statement-breakpoint
CREATE UNIQUE INDEX "tb_jti_unq" ON "token_blacklist" USING btree ("jti");--> statement-breakpoint
CREATE INDEX "tb_user_idx" ON "token_blacklist" USING btree ("user_id");--> statement-breakpoint
CREATE INDEX "tb_token_type_idx" ON "token_blacklist" USING btree ("token_type");--> statement-breakpoint
CREATE INDEX "tb_audience_idx" ON "token_blacklist" USING btree ("audience");--> statement-breakpoint
CREATE INDEX "tb_scope_idx" ON "token_blacklist" USING btree ("scope");--> statement-breakpoint
CREATE INDEX "totp_tenant_idx" ON "totp_devices" USING btree ("tenant_id");--> statement-breakpoint
CREATE INDEX "totp_user_idx" ON "totp_devices" USING btree ("user_id");--> statement-breakpoint
CREATE INDEX "totp_verified_idx" ON "totp_devices" USING btree ("verified");--> statement-breakpoint
CREATE INDEX "totp_last_used_idx" ON "totp_devices" USING btree ("last_used");--> statement-breakpoint
CREATE UNIQUE INDEX "totp_user_name_tenant_unq" ON "totp_devices" USING btree ("user_id","name","tenant_id");--> statement-breakpoint
CREATE INDEX "ud_tenant_idx" ON "user_devices" USING btree ("tenant_id");--> statement-breakpoint
CREATE INDEX "ud_user_idx" ON "user_devices" USING btree ("user_id");--> statement-breakpoint
CREATE INDEX "ud_device_idx" ON "user_devices" USING btree ("device_id");--> statement-breakpoint
CREATE INDEX "ud_device_type_idx" ON "user_devices" USING btree ("device_type");--> statement-breakpoint
CREATE INDEX "ud_trusted_idx" ON "user_devices" USING btree ("is_trusted");--> statement-breakpoint
CREATE INDEX "ud_blocked_idx" ON "user_devices" USING btree ("is_blocked");--> statement-breakpoint
CREATE INDEX "ud_last_seen_idx" ON "user_devices" USING btree ("last_seen_at");--> statement-breakpoint
CREATE UNIQUE INDEX "ud_user_device_unq" ON "user_devices" USING btree ("user_id","device_id");--> statement-breakpoint
CREATE INDEX "uper_user_idx" ON "user_permissions" USING btree ("user_id");--> statement-breakpoint
CREATE INDEX "uper_perm_idx" ON "user_permissions" USING btree ("permission_id");--> statement-breakpoint
CREATE INDEX "uper_granted_by_idx" ON "user_permissions" USING btree ("granted_by");--> statement-breakpoint
CREATE INDEX "up_tenant_idx" ON "user_preferences" USING btree ("tenant_id");--> statement-breakpoint
CREATE INDEX "up_user_idx" ON "user_preferences" USING btree ("user_id");--> statement-breakpoint
CREATE UNIQUE INDEX "up_user_tenant_unq" ON "user_preferences" USING btree ("user_id","tenant_id");--> statement-breakpoint
CREATE INDEX "up_theme_idx" ON "user_preferences" USING btree ("theme");--> statement-breakpoint
CREATE INDEX "up_language_idx" ON "user_preferences" USING btree ("language");--> statement-breakpoint
CREATE INDEX "up_timezone_idx" ON "user_preferences" USING btree ("timezone");--> statement-breakpoint
CREATE INDEX "up_default_tenant_idx" ON "user_preferences" USING btree ("default_tenant_id");--> statement-breakpoint
CREATE INDEX "ur_user_idx" ON "user_roles" USING btree ("user_id");--> statement-breakpoint
CREATE INDEX "ur_role_idx" ON "user_roles" USING btree ("role_id");--> statement-breakpoint
CREATE INDEX "ur_granted_by_idx" ON "user_roles" USING btree ("granted_by");--> statement-breakpoint
CREATE INDEX "us_tenant_idx" ON "user_sessions" USING btree ("tenant_id");--> statement-breakpoint
CREATE INDEX "us_user_idx" ON "user_sessions" USING btree ("user_id");--> statement-breakpoint
CREATE INDEX "us_session_idx" ON "user_sessions" USING btree ("session_id");--> statement-breakpoint
CREATE UNIQUE INDEX "us_session_id_unq" ON "user_sessions" USING btree ("session_id");--> statement-breakpoint
CREATE INDEX "us_active_idx" ON "user_sessions" USING btree ("is_active");--> statement-breakpoint
CREATE INDEX "us_ip_idx" ON "user_sessions" USING btree ("ip_address");--> statement-breakpoint
CREATE INDEX "us_device_idx" ON "user_sessions" USING btree ("device_id");--> statement-breakpoint
CREATE INDEX "us_device_type_idx" ON "user_sessions" USING btree ("device_type");--> statement-breakpoint
CREATE INDEX "us_expires_idx" ON "user_sessions" USING btree ("expires_at");--> statement-breakpoint
CREATE INDEX "us_last_activity_idx" ON "user_sessions" USING btree ("last_activity_at");--> statement-breakpoint
CREATE INDEX "ut_primary_idx" ON "user_tenants" USING btree ("is_primary");--> statement-breakpoint
CREATE INDEX "usr_name_idx" ON "users" USING btree ("name");--> statement-breakpoint
CREATE INDEX "usr_email_idx" ON "users" USING btree ("email");--> statement-breakpoint
CREATE UNIQUE INDEX "usr_email_unq" ON "users" USING btree ("email");--> statement-breakpoint
CREATE INDEX "usr_ext_idx" ON "users" USING btree ("ext_id","ext_provider");--> statement-breakpoint
CREATE INDEX "usr_active_idx" ON "users" USING btree ("active");--> statement-breakpoint
CREATE INDEX "usr_email_verify_idx" ON "users" USING btree ("email_verify_token");--> statement-breakpoint
CREATE INDEX "usr_locked_idx" ON "users" USING btree ("locked_until");--> statement-breakpoint
CREATE INDEX "usr_phone_idx" ON "users" USING btree ("phone");--> statement-breakpoint
CREATE INDEX "usr_location_idx" ON "users" USING btree ("location");--> statement-breakpoint
CREATE INDEX "usr_title_idx" ON "users" USING btree ("title");--> statement-breakpoint
CREATE INDEX "usr_pref_lang_idx" ON "users" USING btree ("pref_lang");--> statement-breakpoint
CREATE INDEX "usr_last_ws_idx" ON "users" USING btree ("last_ws_conn");--> statement-breakpoint
CREATE INDEX "wch_tenant_idx" ON "webauthn_challenges" USING btree ("tenant_id");--> statement-breakpoint
CREATE INDEX "wch_user_idx" ON "webauthn_challenges" USING btree ("user_id");--> statement-breakpoint
CREATE INDEX "wch_challenge_idx" ON "webauthn_challenges" USING btree ("challenge");--> statement-breakpoint
CREATE INDEX "wac_tenant_idx" ON "webauthn_credentials" USING btree ("tenant_id");--> statement-breakpoint
CREATE INDEX "wac_user_idx" ON "webauthn_credentials" USING btree ("user_id");--> statement-breakpoint
CREATE INDEX "wac_cred_id_idx" ON "webauthn_credentials" USING btree ("credential_id");--> statement-breakpoint
CREATE UNIQUE INDEX "wac_cred_id_unq" ON "webauthn_credentials" USING btree ("credential_id");--> statement-breakpoint
CREATE INDEX "wac_last_used_idx" ON "webauthn_credentials" USING btree ("last_used");--> statement-breakpoint
CREATE INDEX "wac_name_idx" ON "webauthn_credentials" USING btree ("name");