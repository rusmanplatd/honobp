CREATE TABLE IF NOT EXISTS "permission_group_mappings" (
	"permission_id" integer NOT NULL,
	"group_id" integer NOT NULL,
	CONSTRAINT "permission_group_mappings_permission_id_group_id_pk" PRIMARY KEY("permission_id","group_id")
);
--> statement-breakpoint
CREATE TABLE IF NOT EXISTS "permission_groups" (
	"id" serial PRIMARY KEY NOT NULL,
	"name" varchar(100) NOT NULL,
	"description" text,
	"tenant_id" integer,
	"created_at" timestamp DEFAULT now(),
	"updated_at" timestamp DEFAULT now()
);
--> statement-breakpoint
CREATE TABLE IF NOT EXISTS "role_inheritance" (
	"child_role_id" integer NOT NULL,
	"parent_role_id" integer NOT NULL,
	"created_at" timestamp DEFAULT now(),
	CONSTRAINT "role_inheritance_child_role_id_parent_role_id_pk" PRIMARY KEY("child_role_id","parent_role_id")
);
--> statement-breakpoint
ALTER TABLE "tenants" ALTER COLUMN "metadata" SET DEFAULT '{}'::jsonb;--> statement-breakpoint
DO $$ BEGIN
 ALTER TABLE "permission_group_mappings" ADD CONSTRAINT "permission_group_mappings_permission_id_permissions_id_fk" FOREIGN KEY ("permission_id") REFERENCES "permissions"("id") ON DELETE cascade ON UPDATE no action;
EXCEPTION
 WHEN duplicate_object THEN null;
END $$;
--> statement-breakpoint
DO $$ BEGIN
 ALTER TABLE "permission_group_mappings" ADD CONSTRAINT "permission_group_mappings_group_id_permission_groups_id_fk" FOREIGN KEY ("group_id") REFERENCES "permission_groups"("id") ON DELETE cascade ON UPDATE no action;
EXCEPTION
 WHEN duplicate_object THEN null;
END $$;
--> statement-breakpoint
DO $$ BEGIN
 ALTER TABLE "permission_groups" ADD CONSTRAINT "permission_groups_tenant_id_tenants_id_fk" FOREIGN KEY ("tenant_id") REFERENCES "tenants"("id") ON DELETE cascade ON UPDATE no action;
EXCEPTION
 WHEN duplicate_object THEN null;
END $$;
--> statement-breakpoint
DO $$ BEGIN
 ALTER TABLE "role_inheritance" ADD CONSTRAINT "role_inheritance_child_role_id_roles_id_fk" FOREIGN KEY ("child_role_id") REFERENCES "roles"("id") ON DELETE cascade ON UPDATE no action;
EXCEPTION
 WHEN duplicate_object THEN null;
END $$;
--> statement-breakpoint
DO $$ BEGIN
 ALTER TABLE "role_inheritance" ADD CONSTRAINT "role_inheritance_parent_role_id_roles_id_fk" FOREIGN KEY ("parent_role_id") REFERENCES "roles"("id") ON DELETE cascade ON UPDATE no action;
EXCEPTION
 WHEN duplicate_object THEN null;
END $$;
