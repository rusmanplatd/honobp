ALTER TABLE "oauth_states" ADD COLUMN "code_verifier" varchar(255);--> statement-breakpoint
ALTER TABLE "oauth_states" ADD COLUMN "nonce" varchar(255);--> statement-breakpoint
ALTER TABLE "sso_providers" ADD COLUMN "is_oidc" boolean DEFAULT false;--> statement-breakpoint
ALTER TABLE "sso_providers" ADD COLUMN "issuer_url" varchar(255);--> statement-breakpoint
ALTER TABLE "sso_providers" ADD COLUMN "discovery_url" varchar(255);--> statement-breakpoint
ALTER TABLE "sso_providers" ADD COLUMN "authorization_endpoint" varchar(255);--> statement-breakpoint
ALTER TABLE "sso_providers" ADD COLUMN "token_endpoint" varchar(255);--> statement-breakpoint
ALTER TABLE "sso_providers" ADD COLUMN "userinfo_endpoint" varchar(255);--> statement-breakpoint
ALTER TABLE "sso_providers" ADD COLUMN "jwks_uri" varchar(255);--> statement-breakpoint
ALTER TABLE "sso_providers" ADD COLUMN "end_session_endpoint" varchar(255);