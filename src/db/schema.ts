import {
  pgTable,
  text,
  varchar,
  timestamp,
  integer,
  primaryKey,
  boolean,
  jsonb,
  uniqueIndex,
  index,
  char,
} from "drizzle-orm/pg-core";
import { sql } from "drizzle-orm";
import { ulid } from "ulid";

// Helper function to generate ULID as default value
const generateUlid = (): string => ulid();

// Define table schemas without references first, then add references later
// This avoids circular reference issues

// Tenants table - initial definition
export const tenants = pgTable(
  "tenants",
  {
    id: char("id", { length: 26 }).primaryKey().$defaultFn(generateUlid),
    name: varchar("name", { length: 255 }).notNull(),
    domain: varchar("domain", { length: 255 }).notNull(),
    settings: text("settings").default("{}"),
    status: varchar("status", { length: 50 }).default("active").notNull(),
    metadata: jsonb("metadata").$type<Record<string, unknown>>().default({}),
    branding: jsonb("branding").default("{}"),
    usageQuota: integer("usage_quota"),
    usageCount: integer("usage_count").default(0),
    parentId: char("parent_id", { length: 26 }), // Reference added later
    inheritSettings: boolean("inherit_settings").default(true),
    lastActivityAt: timestamp("last_activity_at", {
      withTimezone: true,
    }).defaultNow(),
    expiresAt: timestamp("expires_at", { withTimezone: true }),
    tier: varchar("tier", { length: 50 }).default("free"),
    plan: varchar("plan", { length: 50 }),
    industry: varchar("industry", { length: 100 }),
    size: varchar("size", { length: 50 }),
    region: varchar("region", { length: 100 }),
    createdAt: timestamp("created_at", { withTimezone: true })
      .notNull()
      .defaultNow(),
    updatedAt: timestamp("updated_at", { withTimezone: true })
      .notNull()
      .defaultNow(),
    createdBy: char("created_by", { length: 26 }),
    updatedBy: char("updated_by", { length: 26 }),
  },
  (table) => {
    return {
      nameIdx: index("tn_name_idx").on(table.name),
      domainIdx: index("tn_domain_idx").on(table.domain),
      domainUnq: uniqueIndex("tn_domain_unq").on(table.domain),
      statusIdx: index("tn_status_idx").on(table.status),
      parentIdIdx: index("tn_parent_idx").on(table.parentId),
      tierIdx: index("tn_tier_idx").on(table.tier),
      planIdx: index("tn_plan_idx").on(table.plan),
      industryIdx: index("tn_industry_idx").on(table.industry),
      regionIdx: index("tn_region_idx").on(table.region),
      createdByIdx: index("tn_created_by_idx").on(table.createdBy),
    };
  },
);

// Users table
export const users = pgTable(
  "users",
  {
    id: char("id", { length: 26 }).primaryKey().$defaultFn(generateUlid),
    name: varchar("name", { length: 100 }).notNull(),
    email: varchar("email", { length: 255 }).notNull(),
    password: varchar("password", { length: 255 }),
    externalId: char("ext_id", { length: 255 }),
    externalProvider: varchar("ext_provider", { length: 50 }),
    emailVerified: boolean("email_verified").notNull().default(false),
    emailVerificationToken: varchar("email_verify_token", { length: 64 }),
    emailVerificationTokenExpiresAt: timestamp("email_verify_expires", {
      withTimezone: true,
    }),
    passwordChangedAt: timestamp("pwd_changed_at", { withTimezone: true }),
    passwordResetRequired: boolean("pwd_reset_required").default(false),
    failedLoginAttempts: integer("failed_logins").default(0),
    lastFailedLoginAt: timestamp("last_failed_at", {
      withTimezone: true,
    }),
    lockedUntil: timestamp("locked_until", { withTimezone: true }),
    lastLoginAt: timestamp("last_login_at", { withTimezone: true }),
    lastActiveAt: timestamp("last_active_at", { withTimezone: true }),
    recoveryCodesCount: integer("recovery_codes_count").default(0),
    active: boolean("active").notNull().default(true),
    avatarUrl: varchar("avatar_url", { length: 255 }),
    title: varchar("title", { length: 100 }),
    bio: text("bio"),
    phone: varchar("phone", { length: 50 }),
    location: varchar("location", { length: 255 }),
    socialLinks: jsonb("social_links").default("{}"),
    skills: jsonb("skills").default("[]"),
    lastWebsocketConnection: timestamp("last_ws_conn", {
      withTimezone: true,
    }),
    preferredLanguage: varchar("pref_lang", { length: 10 }).default("en"),
    preferredTimezone: varchar("pref_tz", { length: 50 }).default("UTC"),
    createdAt: timestamp("created_at", { withTimezone: true })
      .notNull()
      .defaultNow(),
    updatedAt: timestamp("updated_at", { withTimezone: true })
      .notNull()
      .defaultNow(),
    createdBy: char("created_by", { length: 26 }),
    updatedBy: char("updated_by", { length: 26 }),
  },
  (table) => {
    return {
      nameIdx: index("usr_name_idx").on(table.name),
      emailIdx: index("usr_email_idx").on(table.email),
      emailUnq: uniqueIndex("usr_email_unq").on(table.email),
      externalIdProviderIdx: index("usr_ext_idx").on(
        table.externalId,
        table.externalProvider,
      ),
      activeIdx: index("usr_active_idx").on(table.active),
      emailVerificationTokenIdx: index("usr_email_verify_idx").on(
        table.emailVerificationToken,
      ),
      lockedUntilIdx: index("usr_locked_idx").on(table.lockedUntil),
      phoneIdx: index("usr_phone_idx").on(table.phone),
      locationIdx: index("usr_location_idx").on(table.location),
      titleIdx: index("usr_title_idx").on(table.title),
      preferredLanguageIdx: index("usr_pref_lang_idx").on(
        table.preferredLanguage,
      ),
      lastWebsocketConnectionIdx: index("usr_last_ws_idx").on(
        table.lastWebsocketConnection,
      ),
    };
  },
);

// Helper function to add standard audit fields to tables
const addAuditFields = () => {
  return {
    createdAt: timestamp("created_at", { withTimezone: true })
      .notNull()
      .defaultNow(),
    updatedAt: timestamp("updated_at", { withTimezone: true })
      .notNull()
      .defaultNow(),
    createdBy: char("created_by", { length: 26 }).references(() => users.id, {
      onDelete: "restrict",
    }),
    updatedBy: char("updated_by", { length: 26 }).references(() => users.id, {
      onDelete: "restrict",
    }),
  };
};

// Now add the self-reference to tenants
// This is done separately to avoid circular reference issues
sql`ALTER TABLE ${tenants} ADD CONSTRAINT tenants_parent_id_fkey FOREIGN KEY (parent_id) REFERENCES ${tenants} (id) ON DELETE SET NULL`;

// Add foreign key constraints for audit fields
sql`ALTER TABLE ${tenants} ADD CONSTRAINT tenants_created_by_fkey FOREIGN KEY (created_by) REFERENCES ${users} (id) ON DELETE SET NULL`;
sql`ALTER TABLE ${tenants} ADD CONSTRAINT tenants_updated_by_fkey FOREIGN KEY (updated_by) REFERENCES ${users} (id) ON DELETE SET NULL`;
sql`ALTER TABLE ${users} ADD CONSTRAINT users_created_by_fkey FOREIGN KEY (created_by) REFERENCES ${users} (id) ON DELETE SET NULL`;
sql`ALTER TABLE ${users} ADD CONSTRAINT users_updated_by_fkey FOREIGN KEY (updated_by) REFERENCES ${users} (id) ON DELETE SET NULL`;

// Define Tenant type
export type Tenant = typeof tenants.$inferSelect;
export type NewTenant = typeof tenants.$inferInsert;

// Define User type
export type User = typeof users.$inferSelect;
export type NewUser = typeof users.$inferInsert;

// User Tenants (many-to-many)
export const userTenants = pgTable(
  "user_tenants",
  {
    id: char("id", { length: 26 }).primaryKey().$defaultFn(generateUlid),
    tenantId: char("tenant_id", { length: 26 })
      .notNull()
      .references(() => tenants.id, { onDelete: "cascade" }),
    userId: char("user_id", { length: 26 })
      .notNull()
      .references(() => users.id, { onDelete: "cascade" }),
    isPrimary: boolean("is_primary").notNull().default(false),
    displayName: varchar("display_name", { length: 100 }),
    description: text("description"),
    color: varchar("color", { length: 20 }),
    icon: varchar("icon", { length: 100 }),
    order: integer("order").default(0),
    attributes: jsonb("attributes").$type<Record<string, any>>().default({}),
    status: varchar("status", { length: 50 }).default("active").notNull(),
    ...addAuditFields(),
  },
  (table) => {
    return {
      isPrimaryIdx: index("ut_primary_idx").on(table.isPrimary),
      userTenantUnq: uniqueIndex("ut_user_tenant_unq").on(table.userId, table.tenantId),
    };
  },
);

// Tenant Feature Flags
export const tenantFeatureFlags = pgTable(
  "tenant_features",
  {
    id: char("id", { length: 26 }).primaryKey().$defaultFn(generateUlid),
    tenantId: char("tenant_id", { length: 26 })
      .notNull()
      .references(() => tenants.id, { onDelete: "cascade" }),
    featureKey: varchar("feature_key", { length: 100 }).notNull(),
    enabled: boolean("enabled").notNull().default(true),
    config: jsonb("config").default("{}"),
    ...addAuditFields(),
  },
  (table) => {
    return {
      unq: uniqueIndex("tf_tenant_feature_unq").on(
        table.tenantId,
        table.featureKey,
      ),
    };
  },
);

// Roles table
export const roles = pgTable(
  "roles",
  {
    id: char("id", { length: 26 }).primaryKey().$defaultFn(generateUlid),
    tenantId: char("tenant_id", { length: 26 }).references(() => tenants.id, {
      onDelete: "cascade",
    }),
    name: varchar("name", { length: 100 }).notNull(),
    description: text("description"),
    ...addAuditFields(),
  },
  (table) => {
    return {
      tenantIdIdx: index("role_tenant_idx").on(table.tenantId),
      nameIdx: index("role_name_idx").on(table.name),
      uniqueNamePerTenant: uniqueIndex("role_name_tenant_unq").on(
        table.name,
        table.tenantId,
      ),
    };
  },
);

// Define Role type
export type Role = typeof roles.$inferSelect;
export type NewRole = typeof roles.$inferInsert;

// Permissions table
export const permissions = pgTable(
  "permissions",
  {
    id: char("id", { length: 26 }).primaryKey().$defaultFn(generateUlid),
    tenantId: char("tenant_id", { length: 26 }).references(() => tenants.id, {
      onDelete: "cascade",
    }),
    name: varchar("name", { length: 100 }).notNull(),
    description: text("description"),
    ...addAuditFields(),
  },
  (table) => {
    return {
      unq: uniqueIndex("perm_tenant_name_unq").on(table.tenantId, table.name),
    };
  },
);

// Define Permission type
export type Permission = typeof permissions.$inferSelect;
export type NewPermission = typeof permissions.$inferInsert;

// Role Permissions (many-to-many) - Simplified following Spatie approach
export const rolePermissions = pgTable(
  "role_permissions",
  {
    tenantId: char("tenant_id", { length: 26 }).references(() => tenants.id, {
      onDelete: "cascade",
    }),
    roleId: char("role_id", { length: 26 })
      .notNull()
      .references(() => roles.id, { onDelete: "cascade" }),
    permissionId: char("permission_id", { length: 26 })
      .notNull()
      .references(() => permissions.id, { onDelete: "cascade" }),
    ...addAuditFields(),
  },
  (table) => {
    return {
      pk: primaryKey({
        name: "role_permissions_pkey",
        columns: [table.tenantId, table.roleId, table.permissionId],
      }),
      roleIdIdx: index("rp_role_idx").on(table.roleId),
      permissionIdIdx: index("rp_perm_idx").on(table.permissionId),
    };
  },
);

// User Roles (many-to-many) - Simplified following Spatie approach
export const userRoles = pgTable(
  "user_roles",
  {
    tenantId: char("tenant_id", { length: 26 }).references(() => tenants.id, {
      onDelete: "cascade",
    }),
    userId: char("user_id", { length: 26 })
      .notNull()
      .references(() => users.id, { onDelete: "cascade" }),
    roleId: char("role_id", { length: 26 })
      .notNull()
      .references(() => roles.id, { onDelete: "cascade" }),
    ...addAuditFields(),
  },
  (table) => {
    return {
      pk: primaryKey({
        name: "user_roles_pkey",
        columns: [table.tenantId, table.userId, table.roleId],
      }),
      userIdIdx: index("ur_user_idx").on(table.userId),
      roleIdIdx: index("ur_role_idx").on(table.roleId),
    };
  },
);

// User Permissions (many-to-many) - Direct permission assignments (optional in Spatie)
export const userPermissions = pgTable(
  "user_permissions",
  {
    tenantId: char("tenant_id", { length: 26 }).references(() => tenants.id, {
      onDelete: "cascade",
    }),
    userId: char("user_id", { length: 26 })
      .notNull()
      .references(() => users.id, { onDelete: "cascade" }),
    permissionId: char("permission_id", { length: 26 })
      .notNull()
      .references(() => permissions.id, { onDelete: "cascade" }),
    ...addAuditFields(),
  },
  (table) => {
    return {
      pk: primaryKey({
        name: "user_permissions_pkey",
        columns: [table.tenantId, table.userId, table.permissionId],
      }),
      userIdIdx: index("uper_user_idx").on(table.userId),
      permissionIdIdx: index("uper_perm_idx").on(table.permissionId),
    };
  },
);

// Simplified role and permission system following Spatie's approach
// Removed: roleInheritance, permissionGroups, permissionGroupMappings,
// conditionalPermissions, permissionPolicies, rolePolicyAssignments

// Password reset tokens
export const passwordResetTokens = pgTable(
  "password_reset_tokens",
  {
    id: char("id", { length: 26 }).primaryKey().$defaultFn(generateUlid),
    tenantId: char("tenant_id", { length: 26 }).references(() => tenants.id, {
      onDelete: "cascade",
    }),
    userId: char("user_id", { length: 26 })
      .notNull()
      .references(() => users.id, { onDelete: "cascade" }),
    token: varchar("token", { length: 255 }).notNull(),
    expiresAt: timestamp("expires_at", { withTimezone: true }).notNull(),
    used: boolean("used").default(false),
    ...addAuditFields(),
  },
  (table) => {
    return {
      tenantIdIdx: index("prt_tenant_idx").on(table.tenantId),
      userIdIdx: index("prt_user_idx").on(table.userId),
      tokenIdx: index("prt_token_idx").on(table.token),
      usedIdx: index("prt_used_idx").on(table.used),
    };
  },
);

// SSO Providers
export const ssoProviders = pgTable(
  "sso_providers",
  {
    id: char("id", { length: 26 }).primaryKey().$defaultFn(generateUlid),
    tenantId: char("tenant_id", { length: 26 })
      .notNull()
      .references(() => tenants.id, { onDelete: "cascade" }),
    name: varchar("name", { length: 50 }).notNull(),
    provider: varchar("provider", { length: 50 }).notNull(), // 'google', 'github', 'okta', etc.
    clientId: char("client_id", { length: 255 }).notNull(),
    clientSecret: varchar("client_secret", { length: 255 }).notNull(),
    configJson: text("config_json").default("{}"), // Additional provider-specific configuration
    active: boolean("active").default(true),
    isOidc: boolean("is_oidc").default(false), // Whether this provider uses OIDC
    issuerUrl: varchar("issuer_url", { length: 255 }), // OIDC issuer URL
    discoveryUrl: varchar("discovery_url", { length: 255 }), // OIDC discovery URL
    authorizationEndpoint: varchar("authorization_endpoint", { length: 255 }), // OAuth/OIDC authorization endpoint
    tokenEndpoint: varchar("token_endpoint", { length: 255 }), // OAuth/OIDC token endpoint
    userInfoEndpoint: varchar("userinfo_endpoint", { length: 255 }), // OAuth/OIDC user info endpoint
    jwksUri: varchar("jwks_uri", { length: 255 }), // OIDC JWKS URI for token validation
    endSessionEndpoint: varchar("end_session_endpoint", { length: 255 }), // OIDC logout endpoint
    deviceAuthorizationEndpoint: varchar("device_authorization_endpoint", {
      length: 255,
    }), // OAuth 2.0 device authorization endpoint
    revocationEndpoint: varchar("revocation_endpoint", { length: 255 }), // OAuth 2.0 token revocation endpoint
    supportedFlows: jsonb("supported_flows").default('["authorization_code"]'), // Array of supported OAuth flows
    ...addAuditFields(),
  },
  (table) => {
    return {
      tenantIdIdx: index("sso_tenant_idx").on(table.tenantId),
      activeIdx: index("sso_active_idx").on(table.active),
      providerIdx: index("sso_provider_idx").on(table.provider),
      nameIdx: index("sso_name_idx").on(table.name),
      uniqueNameTenantIdx: uniqueIndex("sso_name_tenant_unq").on(
        table.name,
        table.tenantId,
      ),
    };
  },
);

// Define SSO Provider type
export type SSOProvider = typeof ssoProviders.$inferSelect;
export type NewSSOProvider = typeof ssoProviders.$inferInsert;

// OAuth States
export const oauthStates = pgTable(
  "oauth_states",
  {
    id: char("id", { length: 26 }).primaryKey().$defaultFn(generateUlid),
    tenantId: char("tenant_id", { length: 26 })
      .notNull()
      .references(() => tenants.id, { onDelete: "cascade" }),
    state: varchar("state", { length: 255 }).notNull(),
    providerId: char("provider_id", { length: 26 })
      .notNull()
      .references(() => ssoProviders.id, { onDelete: "cascade" }),
    redirectUrl: text("redirect_url"),
    codeVerifier: varchar("code_verifier", { length: 255 }), // For PKCE
    nonce: varchar("nonce", { length: 255 }), // For OIDC
    expiresAt: timestamp("expires_at", { withTimezone: true }).notNull(),
    ...addAuditFields(),
  },
  (table) => {
    return {
      tenantIdIdx: index("os_tenant_idx").on(table.tenantId),
      providerIdIdx: index("os_provider_idx").on(table.providerId),
      stateIdx: index("os_state_idx").on(table.state),
      stateUnq: uniqueIndex("os_state_unq").on(table.state),
    };
  },
);

// Define OAuth State type
export type OAuthState = typeof oauthStates.$inferSelect;
export type NewOAuthState = typeof oauthStates.$inferInsert;

// OAuth Device Codes
export const oauthDeviceCodes = pgTable(
  "oauth_device_codes",
  {
    id: char("id", { length: 26 }).primaryKey().$defaultFn(generateUlid),
    tenantId: char("tenant_id", { length: 26 })
      .notNull()
      .references(() => tenants.id, { onDelete: "cascade" }),
    deviceCode: varchar("device_code", { length: 255 }).notNull(),
    userCode: varchar("user_code", { length: 20 }).notNull(),
    verificationUri: varchar("verification_uri", { length: 255 }).notNull(),
    verificationUriComplete: varchar("verification_uri_complete", {
      length: 512,
    }),
    providerId: char("provider_id", { length: 26 })
      .notNull()
      .references(() => ssoProviders.id, { onDelete: "cascade" }),
    userId: char("user_id", { length: 26 }).references(() => users.id, {
      onDelete: "cascade",
    }),
    scope: varchar("scope", { length: 255 }),
    status: varchar("status", { length: 20 }).notNull().default("pending"), // pending, authorized, expired, used
    expiresAt: timestamp("expires_at", { withTimezone: true }).notNull(),
    ...addAuditFields(),
  },
  (table) => {
    return {
      tenantIdIdx: index("odc_tenant_idx").on(table.tenantId),
      userIdIdx: index("odc_user_idx").on(table.userId),
      providerIdIdx: index("odc_provider_idx").on(table.providerId),
      statusIdx: index("odc_status_idx").on(table.status),
      deviceCodeIdx: index("odc_device_code_idx").on(table.deviceCode),
      deviceCodeUnq: uniqueIndex("odc_device_code_unq").on(table.deviceCode),
      userCodeIdx: index("odc_user_code_idx").on(table.userCode),
      userCodeUnq: uniqueIndex("odc_user_code_unq").on(table.userCode),
    };
  },
);

// Define OAuth Device Code type
export type OAuthDeviceCode = typeof oauthDeviceCodes.$inferSelect;
export type NewOAuthDeviceCode = typeof oauthDeviceCodes.$inferInsert;

// MFA Settings
export const mfaSettings = pgTable(
  "mfa_settings",
  {
    id: char("id", { length: 26 }).primaryKey().$defaultFn(generateUlid),
    tenantId: char("tenant_id", { length: 26 }).references(() => tenants.id, {
      onDelete: "cascade",
    }),
    userId: char("user_id", { length: 26 })
      .notNull()
      .references(() => users.id, { onDelete: "cascade" }),
    enabled: boolean("enabled").notNull().default(false),
    required: boolean("required").notNull().default(false),
    preferredMethod: varchar("preferred_method", { length: 20 }),
    backupCodes: jsonb("backup_codes"),
    rememberDeviceToken: varchar("remember_device_token", { length: 64 }),
    rememberDeviceExpires: timestamp("remember_device_expires", {
      withTimezone: true,
    }),
    ...addAuditFields(),
  },
  (table) => {
    return {
      tenantIdIdx: index("mfa_tenant_idx").on(table.tenantId),
      userIdIdx: index("mfa_user_idx").on(table.userId),
      uniqueUserIdx: uniqueIndex("mfa_user_unq").on(table.userId),
      enabledIdx: index("mfa_enabled_idx").on(table.enabled),
      requiredIdx: index("mfa_required_idx").on(table.required),
      uniqueUserTenantIdx: uniqueIndex("mfa_user_tenant_unq").on(
        table.userId,
        table.tenantId,
      ),
    };
  },
);

// TOTP (Time-based One-Time Password) for MFA
export const totpDevices = pgTable(
  "totp_devices",
  {
    id: char("id", { length: 26 }).primaryKey().$defaultFn(generateUlid),
    tenantId: char("tenant_id", { length: 26 }).references(() => tenants.id, {
      onDelete: "cascade",
    }),
    userId: char("user_id", { length: 26 })
      .notNull()
      .references(() => users.id, { onDelete: "cascade" }),
    name: varchar("name", { length: 100 }),
    secret: varchar("secret", { length: 100 }).notNull(),
    verified: boolean("verified").notNull().default(false),
    lastUsed: timestamp("last_used"),
    ...addAuditFields(),
  },
  (table) => {
    return {
      tenantIdIdx: index("totp_tenant_idx").on(table.tenantId),
      userIdIdx: index("totp_user_idx").on(table.userId),
      verifiedIdx: index("totp_verified_idx").on(table.verified),
      lastUsedIdx: index("totp_last_used_idx").on(table.lastUsed),
      uniqueUserNameTenantIdx: uniqueIndex("totp_user_name_tenant_unq").on(
        table.userId,
        table.name,
        table.tenantId,
      ),
    };
  },
);

// SMS-based MFA
export const smsDevices = pgTable(
  "sms_devices",
  {
    id: char("id", { length: 26 }).primaryKey().$defaultFn(generateUlid),
    tenantId: char("tenant_id", { length: 26 }).references(() => tenants.id, {
      onDelete: "cascade",
    }),
    userId: char("user_id", { length: 26 })
      .notNull()
      .references(() => users.id, { onDelete: "cascade" }),
    phoneNumber: varchar("phone_number", { length: 20 }).notNull(),
    name: varchar("name", { length: 100 }),
    verified: boolean("verified").notNull().default(false),
    lastUsed: timestamp("last_used"),
    ...addAuditFields(),
  },
  (table) => {
    return {
      tenantIdIdx: index("sms_tenant_idx").on(table.tenantId),
      userIdIdx: index("sms_user_idx").on(table.userId),
      phoneNumberIdx: index("sms_phone_idx").on(table.phoneNumber),
      verifiedIdx: index("sms_verified_idx").on(table.verified),
      lastUsedIdx: index("sms_last_used_idx").on(table.lastUsed),
      uniqueUserPhoneTenantIdx: uniqueIndex("sms_user_phone_tenant_unq").on(
        table.userId,
        table.phoneNumber,
        table.tenantId,
      ),
    };
  },
);

// MFA Verification Codes
export const mfaVerificationCodes = pgTable(
  "mfa_verification_codes",
  {
    id: char("id", { length: 26 }).primaryKey().$defaultFn(generateUlid),
    tenantId: char("tenant_id", { length: 26 }).references(() => tenants.id, {
      onDelete: "cascade",
    }),
    userId: char("user_id", { length: 26 })
      .notNull()
      .references(() => users.id, { onDelete: "cascade" }),
    code: text("code").notNull(),
    method: varchar("method", { length: 20 }).notNull(), // 'totp', 'sms', 'email', 'backup', 'webauthn'
    expiresAt: timestamp("expires_at", { withTimezone: true }).notNull(),
    isUsed: boolean("is_used").notNull().default(false),
    ...addAuditFields(),
  },
  (table) => {
    return {
      tenantIdIdx: index("mvc_tenant_idx").on(table.tenantId),
      userIdIdx: index("mvc_user_idx").on(table.userId),
      isUsedIdx: index("mvc_used_idx").on(table.isUsed),
      methodIdx: index("mvc_method_idx").on(table.method),
    };
  },
);

// Define MFA Verification Code type
export type MfaVerificationCode = typeof mfaVerificationCodes.$inferSelect;
export type NewMfaVerificationCode = typeof mfaVerificationCodes.$inferInsert;

// WebAuthn Credentials
export const webauthnCredentials = pgTable(
  "webauthn_credentials",
  {
    id: char("id", { length: 26 }).primaryKey().$defaultFn(generateUlid),
    tenantId: char("tenant_id", { length: 26 }).references(() => tenants.id, {
      onDelete: "cascade",
    }),
    userId: char("user_id", { length: 26 })
      .notNull()
      .references(() => users.id, { onDelete: "cascade" }),
    credentialId: text("credential_id").notNull(),
    publicKey: text("public_key").notNull(),
    counter: integer("counter").notNull().default(0),
    name: text("name").notNull(),
    transports: jsonb("transports"),
    lastUsed: timestamp("last_used"),
    ...addAuditFields(),
  },
  (table) => {
    return {
      tenantIdIdx: index("wac_tenant_idx").on(table.tenantId),
      userIdIdx: index("wac_user_idx").on(table.userId),
      credentialIdIdx: index("wac_cred_id_idx").on(table.credentialId),
      credentialIdUnq: uniqueIndex("wac_cred_id_unq").on(table.credentialId),
      lastUsedIdx: index("wac_last_used_idx").on(table.lastUsed),
      nameIdx: index("wac_name_idx").on(table.name),
    };
  },
);

// WebAuthn Challenges
export const webauthnChallenges = pgTable(
  "webauthn_challenges",
  {
    id: char("id", { length: 26 }).primaryKey().$defaultFn(generateUlid),
    tenantId: char("tenant_id", { length: 26 }).references(() => tenants.id, {
      onDelete: "cascade",
    }),
    userId: char("user_id", { length: 26 }).references(() => users.id, {
      onDelete: "cascade",
    }),
    challenge: text("challenge").notNull(),
    expiresAt: timestamp("expires_at", { withTimezone: true }).notNull(),
    ...addAuditFields(),
  },
  (table) => {
    return {
      tenantIdIdx: index("wch_tenant_idx").on(table.tenantId),
      userIdIdx: index("wch_user_idx").on(table.userId),
      challengeIdx: index("wch_challenge_idx").on(table.challenge),
    };
  },
);

// Removed tenant role templates - using simple roles instead

// Refresh tokens table
export const refreshTokens = pgTable(
  "refresh_tokens",
  {
    id: char("id", { length: 26 }).primaryKey().$defaultFn(generateUlid),
    tenantId: char("tenant_id", { length: 26 }).references(() => tenants.id, {
      onDelete: "cascade",
    }),
    token: varchar("token", { length: 255 }).notNull(),
    userId: char("user_id", { length: 26 })
      .notNull()
      .references(() => users.id, { onDelete: "cascade" }),
    expiresAt: timestamp("expires_at").notNull(),
    isRevoked: boolean("is_revoked").notNull().default(false),
    family: varchar("family", { length: 64 }).notNull(), // Token family for rotation tracking
    createdByIp: char("created_by_ip", { length: 45 }),
    revokedAt: timestamp("revoked_at"),
    revokedByIp: varchar("revoked_by_ip", { length: 45 }),
    replacedByToken: varchar("replaced_by_token", { length: 255 }),
    ...addAuditFields(),
  },
  (table) => {
    return {
      tenantIdIdx: index("rt_tenant_idx").on(table.tenantId),
      userIdIdx: index("rt_user_idx").on(table.userId),
      familyIdx: index("rt_family_idx").on(table.family),
      isRevokedIdx: index("rt_revoked_idx").on(table.isRevoked),
      tokenIdx: index("rt_token_idx").on(table.token),
      tokenUnq: uniqueIndex("rt_token_unq").on(table.token),
    };
  },
);

// User Sessions table
export const userSessions = pgTable(
  "user_sessions",
  {
    id: char("id", { length: 26 }).primaryKey().$defaultFn(generateUlid),
    sessionId: varchar("session_id", { length: 255 }).notNull(),
    tenantId: char("tenant_id", { length: 26 }).references(() => tenants.id, {
      onDelete: "cascade",
    }),
    userId: char("user_id", { length: 26 })
      .notNull()
      .references(() => users.id, { onDelete: "cascade" }),
    isActive: boolean("is_active").notNull().default(true),
    ipAddress: varchar("ip_address", { length: 45 }),
    userAgent: text("user_agent"),
    deviceId: varchar("device_id", { length: 255 }),
    deviceName: varchar("device_name", { length: 255 }),
    deviceType: varchar("device_type", { length: 50 }),
    location: varchar("location", { length: 255 }),
    lastActivityAt: timestamp("last_activity_at", { withTimezone: true }),
    expiresAt: timestamp("expires_at", { withTimezone: true }).notNull(),
    metadata: jsonb("metadata").default("{}"),
    ...addAuditFields(),
  },
  (table) => {
    return {
      tenantIdIdx: index("us_tenant_idx").on(table.tenantId),
      userIdIdx: index("us_user_idx").on(table.userId),
      sessionIdIdx: index("us_session_idx").on(table.sessionId),
      sessionIdUnq: uniqueIndex("us_session_id_unq").on(table.sessionId),
      isActiveIdx: index("us_active_idx").on(table.isActive),
      ipAddressIdx: index("us_ip_idx").on(table.ipAddress),
      deviceIdIdx: index("us_device_idx").on(table.deviceId),
      deviceTypeIdx: index("us_device_type_idx").on(table.deviceType),
      expiresAtIdx: index("us_expires_idx").on(table.expiresAt),
      lastActivityAtIdx: index("us_last_activity_idx").on(table.lastActivityAt),
    };
  },
);

// Define UserSession type
export type UserSession = typeof userSessions.$inferSelect;
export type NewUserSession = typeof userSessions.$inferInsert;

// User Devices table
export const userDevices = pgTable(
  "user_devices",
  {
    id: char("id", { length: 26 }).primaryKey().$defaultFn(generateUlid),
    tenantId: char("tenant_id", { length: 26 }).references(() => tenants.id, {
      onDelete: "cascade",
    }),
    userId: char("user_id", { length: 26 })
      .notNull()
      .references(() => users.id, { onDelete: "cascade" }),
    deviceId: varchar("device_id", { length: 255 }).notNull(),
    deviceName: varchar("device_name", { length: 255 }),
    deviceType: varchar("device_type", { length: 50 }),
    browserName: varchar("browser_name", { length: 100 }),
    browserVersion: varchar("browser_version", { length: 50 }),
    osName: varchar("os_name", { length: 100 }),
    osVersion: varchar("os_version", { length: 50 }),
    isMobile: boolean("is_mobile").default(false),
    isTablet: boolean("is_tablet").default(false),
    isDesktop: boolean("is_desktop").default(false),
    screenResolution: varchar("screen_resolution", { length: 50 }),
    timezone: varchar("timezone", { length: 50 }),
    language: varchar("language", { length: 10 }),
    lastSeenAt: timestamp("last_seen_at", { withTimezone: true }),
    firstSeenAt: timestamp("first_seen_at", { withTimezone: true }),
    ipAddress: varchar("ip_address", { length: 45 }),
    location: varchar("location", { length: 255 }),
    isTrusted: boolean("is_trusted").default(false),
    isBlocked: boolean("is_blocked").default(false),
    metadata: jsonb("metadata").default("{}"),
    ...addAuditFields(),
  },
  (table) => {
    return {
      tenantIdIdx: index("ud_tenant_idx").on(table.tenantId),
      userIdIdx: index("ud_user_idx").on(table.userId),
      deviceIdIdx: index("ud_device_idx").on(table.deviceId),
      deviceTypeIdx: index("ud_device_type_idx").on(table.deviceType),
      isTrustedIdx: index("ud_trusted_idx").on(table.isTrusted),
      isBlockedIdx: index("ud_blocked_idx").on(table.isBlocked),
      lastSeenAtIdx: index("ud_last_seen_idx").on(table.lastSeenAt),
      uniqueUserDeviceIdx: uniqueIndex("ud_user_device_unq").on(
        table.userId,
        table.deviceId,
      ),
    };
  },
);

// Define UserDevice type
export type UserDevice = typeof userDevices.$inferSelect;
export type NewUserDevice = typeof userDevices.$inferInsert;

// Audit logs table
export const auditLogs = pgTable(
  "audit_logs",
  {
    id: char("id", { length: 26 }).primaryKey().$defaultFn(generateUlid),
    tenantId: char("tenant_id", { length: 26 }).references(() => tenants.id, {
      onDelete: "cascade",
    }),
    userId: char("user_id", { length: 26 }).references(() => users.id, {
      onDelete: "set null",
    }),
    action: varchar("action", { length: 100 }).notNull(),
    resource: varchar("resource", { length: 100 }),
    resourceId: varchar("resource_id", { length: 100 }),
    details: jsonb("details").default("{}"),
    ipAddress: varchar("ip_address", { length: 45 }),
    userAgent: text("user_agent"),
    timestamp: timestamp("timestamp", { withTimezone: true })
      .notNull()
      .defaultNow(),
    success: boolean("success").default(true),
    errorMessage: text("error_message"),
    sessionId: varchar("session_id", { length: 255 }),
    requestId: varchar("request_id", { length: 255 }),
    ...addAuditFields(),
  },
  (table) => {
    return {
      tenantIdIdx: index("al_tenant_idx").on(table.tenantId),
      userIdIdx: index("al_user_idx").on(table.userId),
      actionIdx: index("al_action_idx").on(table.action),
      resourceIdx: index("al_resource_idx").on(table.resource),
      resourceIdIdx: index("al_resource_id_idx").on(table.resourceId),
      timestampIdx: index("al_timestamp_idx").on(table.timestamp),
      successIdx: index("al_success_idx").on(table.success),
      sessionIdIdx: index("al_session_idx").on(table.sessionId),
      requestIdIdx: index("al_request_idx").on(table.requestId),
    };
  },
);

// Define AuditLog type
export type AuditLog = typeof auditLogs.$inferSelect;
export type NewAuditLog = typeof auditLogs.$inferInsert;

// Token blacklist for revoked access tokens
export const tokenBlacklist = pgTable(
  "token_blacklist",
  {
    id: char("id", { length: 26 }).primaryKey().$defaultFn(generateUlid),
    tenantId: char("tenant_id", { length: 26 }).references(() => tenants.id, {
      onDelete: "cascade",
    }),
    jti: varchar("jti", { length: 255 }).notNull(),
    expiresAt: timestamp("expires_at").notNull(),
    userId: char("user_id", { length: 26 }).references(() => users.id, {
      onDelete: "cascade",
    }),
    tokenType: varchar("token_type", { length: 20 }).default("access"),
    reason: varchar("reason", { length: 100 }),
    revokedByIp: varchar("revoked_by_ip", { length: 45 }),
    issuedAt: timestamp("issued_at"),
    audience: varchar("audience", { length: 255 }),
    scope: varchar("scope", { length: 255 }),
    ...addAuditFields(),
  },
  (table) => {
    return {
      tenantIdIdx: index("tb_tenant_idx").on(table.tenantId),
      jtiIdx: index("tb_jti_idx").on(table.jti),
      jtiUnq: uniqueIndex("tb_jti_unq").on(table.jti),
      userIdIdx: index("tb_user_idx").on(table.userId),
      tokenTypeIdx: index("tb_token_type_idx").on(table.tokenType),
      audienceIdx: index("tb_audience_idx").on(table.audience),
      scopeIdx: index("tb_scope_idx").on(table.scope),
    };
  },
);

export const loginAttempts = pgTable(
  "login_attempts",
  {
    id: char("id", { length: 26 }).primaryKey().$defaultFn(generateUlid),
    tenantId: char("tenant_id", { length: 26 }).references(() => tenants.id, {
      onDelete: "cascade",
    }),
    userId: char("user_id", { length: 26 })
      .notNull()
      .references(() => users.id, { onDelete: "cascade" }),
    success: boolean("success").notNull().default(false),
    ipAddress: varchar("ip_address", { length: 45 }),
    userAgent: text("user_agent"),
    geoCountry: varchar("geo_country", { length: 2 }),
    geoRegion: varchar("geo_region", { length: 100 }),
    geoCity: varchar("geo_city", { length: 100 }),
    ...addAuditFields(),
  },
  (table) => {
    return {
      tenantIdIdx: index("la_tenant_idx").on(table.tenantId),
      userIdIdx: index("la_user_idx").on(table.userId),
      successIdx: index("la_success_idx").on(table.success),
      ipAddressIdx: index("la_ip_idx").on(table.ipAddress),
      geoCountryIdx: index("la_geo_country_idx").on(table.geoCountry),
    };
  },
);

// Notification templates
export const notificationTemplates = pgTable(
  "notification_templates",
  {
    id: char("id", { length: 26 }).primaryKey().$defaultFn(generateUlid),
    tenantId: char("tenant_id", { length: 26 }).references(() => tenants.id, {
      onDelete: "cascade",
    }),
    name: varchar("name", { length: 100 }).notNull(),
    description: text("description"),
    type: varchar("type", { length: 50 }).notNull(), // 'email', 'sms', 'in-app'
    subject: varchar("subject", { length: 255 }),
    content: text("content").notNull(),
    variables: jsonb("variables").default("[]"),
    isSystem: boolean("is_system").default(false),
    active: boolean("active").default(true),
    category: varchar("category", { length: 100 }),
    ...addAuditFields(),
  },
  (table) => {
    return {
      tenantIdIdx: index("nt_tenant_idx").on(table.tenantId),
      nameIdx: index("nt_name_idx").on(table.name),
      typeIdx: index("nt_type_idx").on(table.type),
      isSystemIdx: index("nt_system_idx").on(table.isSystem),
      activeIdx: index("nt_active_idx").on(table.active),
      categoryIdx: index("nt_category_idx").on(table.category),
      uniqueNameTenantIdx: uniqueIndex("nt_name_tenant_unq").on(
        table.name,
        table.tenantId,
      ),
    };
  },
);

// Define Notification Template type
export type NotificationTemplate = typeof notificationTemplates.$inferSelect;
export type NewNotificationTemplate = typeof notificationTemplates.$inferInsert;

// User notifications
export const notifications = pgTable(
  "notifications",
  {
    id: char("id", { length: 26 }).primaryKey().$defaultFn(generateUlid),
    tenantId: char("tenant_id", { length: 26 }).references(() => tenants.id, {
      onDelete: "cascade",
    }),
    userId: char("user_id", { length: 26 })
      .notNull()
      .references(() => users.id, { onDelete: "cascade" }),
    templateId: char("template_id", { length: 26 }).references(
      () => notificationTemplates.id,
      { onDelete: "set null" },
    ),
    title: varchar("title", { length: 255 }).notNull(),
    content: text("content").notNull(),
    message: text("message"), // Additional field for compatibility
    type: varchar("type", { length: 50 }).notNull(), // 'info', 'warning', 'error', 'success'
    status: varchar("status", { length: 20 }).default("unread").notNull(), // 'unread', 'read'
    isRead: boolean("is_read").default(false).notNull(), // Additional boolean flag for read status
    metadata: jsonb("metadata").default("{}"),
    data: jsonb("data").default("{}"), // Additional structured data
    readAt: timestamp("read_at"),
    expiresAt: timestamp("expires_at"),
    ...addAuditFields(),
  },
  (table) => {
    return {
      tenantIdIdx: index("notif_tenant_idx").on(table.tenantId),
      userIdIdx: index("notif_user_idx").on(table.userId),
      statusIdx: index("notif_status_idx").on(table.status),
      isReadIdx: index("notif_read_idx").on(table.isRead),
      typeIdx: index("notif_type_idx").on(table.type),
    };
  },
);

// Define Notification type
export type Notification = typeof notifications.$inferSelect;
export type NewNotification = typeof notifications.$inferInsert;

// Notification channels
export const notificationChannels = pgTable(
  "notification_channels",
  {
    id: char("id", { length: 26 }).primaryKey().$defaultFn(generateUlid),
    tenantId: char("tenant_id", { length: 26 }).references(() => tenants.id, {
      onDelete: "cascade",
    }),
    userId: char("user_id", { length: 26 })
      .notNull()
      .references(() => users.id, { onDelete: "cascade" }),
    channel: varchar("channel", { length: 50 }).notNull(), // 'email', 'sms', 'push', 'in-app'
    enabled: boolean("enabled").default(true),
    configuration: jsonb("configuration").default("{}"), // Channel-specific configuration
    ...addAuditFields(),
  },
  (table) => {
    return {
      tenantIdIdx: index("nc_tenant_idx").on(table.tenantId),
      userIdIdx: index("nc_user_idx").on(table.userId),
      channelIdx: index("nc_channel_idx").on(table.channel),
      enabledIdx: index("nc_enabled_idx").on(table.enabled),
      uniqueUserChannelIdx: uniqueIndex("nc_user_channel_unq").on(
        table.userId,
        table.channel,
      ),
      uniqueUserChannelTenantIdx: uniqueIndex("nc_user_channel_tenant_unq").on(
        table.userId,
        table.channel,
        table.tenantId,
      ),
    };
  },
);

// Define Notification Channel type
export type NotificationChannel = typeof notificationChannels.$inferSelect;
export type NewNotificationChannel = typeof notificationChannels.$inferInsert;

// Notification delivery records
export const notificationDeliveries = pgTable(
  "notification_deliveries",
  {
    id: char("id", { length: 26 }).primaryKey().$defaultFn(generateUlid),
    tenantId: char("tenant_id", { length: 26 }).references(() => tenants.id, {
      onDelete: "cascade",
    }),
    notificationId: char("notification_id", { length: 26 })
      .notNull()
      .references(() => notifications.id, { onDelete: "cascade" }),
    channel: varchar("channel", { length: 50 }).notNull(), // 'email', 'sms', 'push', 'in-app'
    status: varchar("status", { length: 20 }).default("pending").notNull(), // 'pending', 'sent', 'delivered', 'failed'
    error: text("error"),
    sentAt: timestamp("sent_at"),
    deliveredAt: timestamp("delivered_at"),
    userId: char("user_id", { length: 26 }).references(() => users.id, {
      onDelete: "cascade",
    }),
    externalId: char("external_id", { length: 255 }),
    provider: varchar("provider", { length: 50 }),
    ...addAuditFields(),
  },
  (table) => {
    return {
      tenantIdIdx: index("nd_tenant_idx").on(table.tenantId),
      notificationIdIdx: index("nd_notif_idx").on(table.notificationId),
      channelIdx: index("nd_channel_idx").on(table.channel),
      statusIdx: index("nd_status_idx").on(table.status),
      userIdIdx: index("nd_user_idx").on(table.userId),
      externalIdIdx: index("nd_ext_id_idx").on(table.externalId),
      providerIdx: index("nd_provider_idx").on(table.provider),
    };
  },
);

// Define Notification Delivery type
export type NotificationDelivery = typeof notificationDeliveries.$inferSelect;
export type NewNotificationDelivery =
  typeof notificationDeliveries.$inferInsert;

// User notification preferences
export const notificationPreferences = pgTable(
  "notification_preferences",
  {
    id: char("id", { length: 26 }).primaryKey().$defaultFn(generateUlid),
    tenantId: char("tenant_id", { length: 26 }).references(() => tenants.id, {
      onDelete: "cascade",
    }),
    userId: char("user_id", { length: 26 })
      .notNull()
      .references(() => users.id, { onDelete: "cascade" }),
    category: varchar("category", { length: 100 }).notNull(), // 'security', 'marketing', 'updates', etc.
    channels: jsonb("channels").default("[]"), // Array of enabled channels for this category
    enabled: boolean("enabled").default(true),
    ...addAuditFields(),
  },
  (table) => {
    return {
      tenantIdIdx: index("np_tenant_idx").on(table.tenantId),
      userIdIdx: index("np_user_idx").on(table.userId),
      categoryIdx: index("np_category_idx").on(table.category),
      enabledIdx: index("np_enabled_idx").on(table.enabled),
      uniqueUserTenantCategoryIdx: uniqueIndex(
        "np_user_tenant_category_unq",
      ).on(table.userId, table.tenantId, table.category),
    };
  },
);

// Define Notification Preference type
export type NotificationPreference =
  typeof notificationPreferences.$inferSelect;
export type NewNotificationPreference =
  typeof notificationPreferences.$inferInsert;

// Add WebSocket devices table
export const notificationWebsocketDevices = pgTable(
  "notif_ws_devices",
  {
    id: char("id", { length: 26 }).primaryKey().$defaultFn(generateUlid),
    tenantId: char("tenant_id", { length: 26 }).references(() => tenants.id, {
      onDelete: "cascade",
    }),
    userId: char("user_id", { length: 26 })
      .notNull()
      .references(() => users.id, { onDelete: "cascade" }),
    deviceToken: varchar("device_token", { length: 255 }).notNull(),
    deviceName: varchar("device_name", { length: 255 }),
    deviceType: varchar("device_type", { length: 50 }),
    lastActiveAt: timestamp("last_active_at"),
    ...addAuditFields(),
  },
  (table) => {
    return {
      tenantIdIdx: index("nwd_tenant_idx").on(table.tenantId),
      userIdIdx: index("nwd_user_idx").on(table.userId),
      deviceTokenUnq: uniqueIndex("nwd_device_token_unq").on(table.deviceToken),
      deviceTypeIdx: index("nwd_device_type_idx").on(table.deviceType),
    };
  },
);

// Types
export type NotificationWebsocketDevice =
  typeof notificationWebsocketDevices.$inferSelect;
export type NewNotificationWebsocketDevice =
  typeof notificationWebsocketDevices.$inferInsert;

// User Preferences
export const userPreferences = pgTable(
  "user_preferences",
  {
    id: char("id", { length: 26 }).primaryKey().$defaultFn(generateUlid),
    tenantId: char("tenant_id", { length: 26 }).references(() => tenants.id, {
      onDelete: "cascade",
    }),
    userId: char("user_id", { length: 26 })
      .notNull()
      .references(() => users.id, { onDelete: "cascade" }),
    theme: varchar("theme", { length: 50 }).default("light"),
    language: varchar("language", { length: 10 }).default("en"),
    timezone: varchar("timezone", { length: 50 }).default("UTC"),
    dateFormat: varchar("date_format", { length: 20 }).default("YYYY-MM-DD"),
    timeFormat: varchar("time_format", { length: 20 }).default("HH:mm:ss"),
    defaultTenantId: char("default_tenant_id", { length: 26 }).references(
      () => tenants.id,
      { onDelete: "set null" },
    ),
    notifications: jsonb("notifications").default("{}"),
    accessibility: jsonb("accessibility").default("{}"),
    customSettings: jsonb("custom_settings").default("{}"),
    ...addAuditFields(),
  },
  (table) => {
    return {
      tenantIdIdx: index("up_tenant_idx").on(table.tenantId),
      userIdIdx: index("up_user_idx").on(table.userId),
      uniqueUserTenantIdx: uniqueIndex("up_user_tenant_unq").on(
        table.userId,
        table.tenantId,
      ),
      themeIdx: index("up_theme_idx").on(table.theme),
      languageIdx: index("up_language_idx").on(table.language),
      timezoneIdx: index("up_timezone_idx").on(table.timezone),
      defaultTenantIdIdx: index("up_default_tenant_idx").on(
        table.defaultTenantId,
      ),
    };
  },
);

// Define User Preference type
export type UserPreference = typeof userPreferences.$inferSelect;
export type NewUserPreference = typeof userPreferences.$inferInsert;

// Removed complex permission features - keeping simple role-permission system

// Services table
export const services = pgTable(
  "services",
  {
    id: char("id", { length: 26 }).primaryKey().$defaultFn(generateUlid),
    tenantId: char("tenant_id", { length: 26 }).references(() => tenants.id, {
      onDelete: "cascade",
    }),
    name: varchar("name", { length: 100 }).notNull(),
    description: text("description"),
    category: varchar("category", { length: 50 }).notNull(),
    icon: varchar("icon", { length: 100 }),
    color: varchar("color", { length: 20 }),
    status: varchar("status", { length: 50 }).default("active").notNull(),
    metadata: jsonb("metadata").$type<Record<string, unknown>>().default({}),
    order: integer("order").default(0),
    ...addAuditFields(),
  },
  (table) => {
    return {
      tenantIdIdx: index("svc_tenant_idx").on(table.tenantId),
      nameIdx: index("svc_name_idx").on(table.name),
      categoryIdx: index("svc_category_idx").on(table.category),
      statusIdx: index("svc_status_idx").on(table.status),
      uniqueNamePerTenant: uniqueIndex("svc_name_tenant_unq").on(
        table.name,
        table.tenantId,
      ),
    };
  },
);

// Projects table
export const projects = pgTable(
  "projects",
  {
    id: char("id", { length: 26 }).primaryKey().$defaultFn(generateUlid),
    tenantId: char("tenant_id", { length: 26 }).references(() => tenants.id, {
      onDelete: "cascade",
    }),
    name: varchar("name", { length: 100 }).notNull(),
    description: text("description"),
    imageUrl: varchar("image_url", { length: 255 }),
    imageAlt: varchar("image_alt", { length: 255 }),
    status: varchar("status", { length: 50 }).default("active").notNull(),
    priority: integer("priority").default(0),
    startDate: timestamp("start_date", { withTimezone: true }),
    endDate: timestamp("end_date", { withTimezone: true }),
    completedAt: timestamp("completed_at", { withTimezone: true }),
    tags: jsonb("tags").default("[]"),
    metadata: jsonb("metadata").$type<Record<string, unknown>>().default({}),
    ...addAuditFields(),
  },
  (table) => {
    return {
      tenantIdIdx: index("proj_tenant_idx").on(table.tenantId),
      nameIdx: index("proj_name_idx").on(table.name),
      statusIdx: index("proj_status_idx").on(table.status),
      priorityIdx: index("proj_priority_idx").on(table.priority),
      uniqueNamePerTenant: uniqueIndex("proj_name_tenant_unq").on(
        table.name,
        table.tenantId,
      ),
    };
  },
);

// Project Services (many-to-many relationship)
export const projectServices = pgTable(
  "project_services",
  {
    projectId: char("project_id", { length: 26 })
      .notNull()
      .references(() => projects.id, { onDelete: "cascade" }),
    serviceId: char("service_id", { length: 26 })
      .notNull()
      .references(() => services.id, { onDelete: "cascade" }),
    ...addAuditFields(),
  },
  (table) => {
    return {
      pk: primaryKey({
        name: "project_services_pkey",
        columns: [table.projectId, table.serviceId],
      }),
    };
  },
);

// Define Service type
export type Service = typeof services.$inferSelect;
export type NewService = typeof services.$inferInsert;

// Define Project type
export type Project = typeof projects.$inferSelect;
export type NewProject = typeof projects.$inferInsert;

// Define ProjectService type
export type ProjectService = typeof projectServices.$inferSelect;
export type NewProjectService = typeof projectServices.$inferInsert;
