import { pgTable, serial, text, varchar, timestamp, integer, primaryKey, boolean, jsonb, uniqueIndex, index, char } from 'drizzle-orm/pg-core';
import { sql } from 'drizzle-orm';
import { ulid } from 'ulid';

// Helper function to generate ULID as default value
const generateUlid = (): string => ulid();

// Define table schemas without references first, then add references later
// This avoids circular reference issues

// Tenants table - initial definition
export const tenants = pgTable('tenants', {
  id: char('id', { length: 26 }).primaryKey().$defaultFn(generateUlid),
  name: varchar('name', { length: 255 }).notNull(),
  domain: varchar('domain', { length: 255 }).notNull().unique(),
  settings: text('settings').default('{}'),
  status: varchar('status', { length: 50 }).default('active').notNull(),
  metadata: jsonb('metadata').$type<Record<string, any>>().default({}),
  branding: jsonb('branding').default('{}'),
  usageQuota: integer('usage_quota'),
  usageCount: integer('usage_count').default(0),
  parentId: char('parent_id', { length: 26 }), // Reference added later
  inheritSettings: boolean('inherit_settings').default(true),
  lastActivityAt: timestamp('last_activity_at', { withTimezone: true }).defaultNow(),
  expiresAt: timestamp('expires_at', { withTimezone: true }),
  tier: varchar('tier', { length: 50 }).default('free'),
  plan: varchar('plan', { length: 50 }),
  industry: varchar('industry', { length: 100 }),
  size: varchar('size', { length: 50 }),
  region: varchar('region', { length: 100 }),
  createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
  updatedAt: timestamp('updated_at', { withTimezone: true }).notNull().defaultNow(),
  createdBy: char('created_by', { length: 26 }),
  updatedBy: char('updated_by', { length: 26 }),
}, (table) => {
  return {
    nameIdx: index('idx_tenants_name').on(table.name),
    domainIdx: index('idx_tenants_domain').on(table.domain),
    statusIdx: index('idx_tenants_status').on(table.status),
    parentIdIdx: index('idx_tenants_parent_id').on(table.parentId),
    tierIdx: index('idx_tenants_tier').on(table.tier),
    planIdx: index('idx_tenants_plan').on(table.plan),
    industryIdx: index('idx_tenants_industry').on(table.industry),
    regionIdx: index('idx_tenants_region').on(table.region),
    createdByIdx: index('idx_tenants_created_by').on(table.createdBy),
  };
});

// Users table
export const users = pgTable('users', {
  id: char('id', { length: 26 }).primaryKey().$defaultFn(generateUlid),
  name: varchar('name', { length: 100 }).notNull(),
  email: varchar('email', { length: 255 }).notNull().unique(),
  password: varchar('password', { length: 255 }),
  externalId: char('external_id', { length: 255 }),
  externalProvider: varchar('external_provider', { length: 50 }),
  emailVerified: boolean('email_verified').notNull().default(false),
  emailVerificationToken: varchar('email_verification_token', { length: 64 }),
  emailVerificationTokenExpiresAt: timestamp('email_verification_token_expires_at', { withTimezone: true }),
  passwordChangedAt: timestamp('password_changed_at', { withTimezone: true }),
  passwordResetRequired: boolean('password_reset_required').default(false),
  failedLoginAttempts: integer('failed_login_attempts').default(0),
  lastFailedLoginAt: timestamp('last_failed_login_at', { withTimezone: true }),
  lockedUntil: timestamp('locked_until', { withTimezone: true }),
  lastLoginAt: timestamp('last_login_at', { withTimezone: true }),
  lastActiveAt: timestamp('last_active_at', { withTimezone: true }),
  recoveryCodesCount: integer('recovery_codes_count').default(0),
  active: boolean('active').notNull().default(true),
  avatarUrl: varchar('avatar_url', { length: 255 }),
  title: varchar('title', { length: 100 }),
  bio: text('bio'),
  phone: varchar('phone', { length: 50 }),
  location: varchar('location', { length: 255 }),
  socialLinks: jsonb('social_links').default('{}'),
  skills: jsonb('skills').default('[]'),
  lastWebsocketConnection: timestamp('last_websocket_connection', { withTimezone: true }),
  preferredLanguage: varchar('preferred_language', { length: 10 }).default('en'),
  preferredTimezone: varchar('preferred_timezone', { length: 50 }).default('UTC'),
  createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
  updatedAt: timestamp('updated_at', { withTimezone: true }).notNull().defaultNow(),
  createdBy: char('created_by', { length: 26 }),
  updatedBy: char('updated_by', { length: 26 }),
}, (table) => {
  return {
    nameIdx: index('idx_users_name').on(table.name),
    emailIdx: index('idx_users_email').on(table.email),
    externalIdProviderIdx: index('idx_users_external_id_provider').on(table.externalId, table.externalProvider),
    activeIdx: index('idx_users_active').on(table.active),
    emailVerificationTokenIdx: index('idx_users_email_verification_token').on(table.emailVerificationToken),
    lockedUntilIdx: index('idx_users_locked_until').on(table.lockedUntil),
    phoneIdx: index('idx_users_phone').on(table.phone),
    locationIdx: index('idx_users_location').on(table.location),
    titleIdx: index('idx_users_title').on(table.title),
    preferredLanguageIdx: index('idx_users_preferred_language').on(table.preferredLanguage),
    lastWebsocketConnectionIdx: index('idx_users_last_websocket_connection').on(table.lastWebsocketConnection),
  };
});

// Helper function to add standard audit fields to tables
const addAuditFields = () => {
  return {
    createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
    updatedAt: timestamp('updated_at', { withTimezone: true }).notNull().defaultNow(),
    createdBy: char('created_by', { length: 26 }).references(() => users.id, { onDelete: 'restrict' }),
    updatedBy: char('updated_by', { length: 26 }).references(() => users.id, { onDelete: 'restrict' }),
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
export const userTenants = pgTable('user_tenants', {
  tenantId: char('tenant_id', { length: 26 }).notNull().references(() => tenants.id, { onDelete: 'cascade' }),
  userId: char('user_id', { length: 26 }).notNull().references(() => users.id, { onDelete: 'cascade' }),
  isPrimary: boolean('is_primary').notNull().default(false),
  displayName: varchar('display_name', { length: 100 }),
  description: text('description'),
  color: varchar('color', { length: 20 }),
  icon: varchar('icon', { length: 100 }),
  order: integer('order').default(0),
  attributes: jsonb('attributes').$type<Record<string, any>>().default({}),
  status: varchar('status', { length: 50 }).default('active').notNull(),
  ...addAuditFields(),
}, (table) => {
  return {
    pk: primaryKey(table.tenantId, table.userId),
    isPrimaryIdx: index('idx_user_tenants_is_primary').on(table.isPrimary),
  };
});

// Tenant Feature Flags
export const tenantFeatureFlags = pgTable('tenant_feature_flags', {
  id: char('id', { length: 26 }).primaryKey().$defaultFn(generateUlid),
  tenantId: char('tenant_id', { length: 26 }).notNull().references(() => tenants.id, { onDelete: 'cascade' }),
  featureKey: varchar('feature_key', { length: 100 }).notNull(),
  enabled: boolean('enabled').notNull().default(true),
  config: jsonb('config').default('{}'),
  ...addAuditFields(),
}, (table) => {
  return {
    unq: uniqueIndex('tenant_feature_flags_tenant_id_feature_key_idx').on(table.tenantId, table.featureKey),
  };
});

// Roles table
export const roles = pgTable('roles', {
  id: char('id', { length: 26 }).primaryKey().$defaultFn(generateUlid),
  tenantId: char('tenant_id', { length: 26 }).references(() => tenants.id, { onDelete: 'cascade' }),
  name: varchar('name', { length: 100 }).notNull(),
  description: text('description'),
  ...addAuditFields(),
}, (table) => {
  return {
    tenantIdIdx: index('idx_roles_tenant_id').on(table.tenantId),
    nameIdx: index('idx_roles_name').on(table.name),
    uniqueNamePerTenant: uniqueIndex('unique_role_name_tenant_id').on(table.name, table.tenantId),
  };
});

// Define Role type
export type Role = typeof roles.$inferSelect;
export type NewRole = typeof roles.$inferInsert;

// Permissions table
export const permissions = pgTable('permissions', {
  id: char('id', { length: 26 }).primaryKey().$defaultFn(generateUlid),
  tenantId: char('tenant_id', { length: 26 }).references(() => tenants.id, { onDelete: 'cascade' }),
  name: varchar('name', { length: 100 }).notNull(),
  description: text('description'),
  ...addAuditFields(),
}, (table) => {
  return {
    unq: uniqueIndex('permissions_tenant_id_name_idx').on(table.tenantId, table.name),
  };
});

// Define Permission type
export type Permission = typeof permissions.$inferSelect;
export type NewPermission = typeof permissions.$inferInsert;

// Role Permissions (many-to-many)
export const rolePermissions = pgTable('role_permissions', {
  tenantId: char('tenant_id', { length: 26 }).references(() => tenants.id, { onDelete: 'cascade' }),
  roleId: char('role_id', { length: 26 }).notNull().references(() => roles.id, { onDelete: 'cascade' }),
  permissionId: char('permission_id', { length: 26 }).notNull().references(() => permissions.id, { onDelete: 'cascade' }),
  grantedAt: timestamp('granted_at', { withTimezone: true }).notNull().defaultNow(),
  grantedBy: char('granted_by', { length: 26 }).references(() => users.id, { onDelete: 'set null' }),
  ...addAuditFields(),
}, (table) => {
  return {
    pk: primaryKey(table.tenantId, table.roleId, table.permissionId),
    roleIdIdx: index('idx_role_permissions_role_id').on(table.roleId),
    permissionIdIdx: index('idx_role_permissions_permission_id').on(table.permissionId),
    grantedByIdx: index('idx_role_permissions_granted_by').on(table.grantedBy),
  };
});

// User Roles (many-to-many)
export const userRoles = pgTable('user_roles', {
  tenantId: char('tenant_id', { length: 26 }).references(() => tenants.id, { onDelete: 'cascade' }),
  userId: char('user_id', { length: 26 }).notNull().references(() => users.id, { onDelete: 'cascade' }),
  roleId: char('role_id', { length: 26 }).notNull().references(() => roles.id, { onDelete: 'cascade' }),
  grantedAt: timestamp('granted_at', { withTimezone: true }).notNull().defaultNow(),
  grantedBy: char('granted_by', { length: 26 }).references(() => users.id, { onDelete: 'set null' }),
  expiresAt: timestamp('expires_at', { withTimezone: true }),
  ...addAuditFields(),
}, (table) => {
  return {
    pk: primaryKey(table.tenantId, table.userId, table.roleId),
    userIdIdx: index('idx_user_roles_user_id').on(table.userId),
    roleIdIdx: index('idx_user_roles_role_id').on(table.roleId),
    grantedByIdx: index('idx_user_roles_granted_by').on(table.grantedBy),
  };
});

// User Permissions (many-to-many) - Direct permission assignments
export const userPermissions = pgTable('user_permissions', {
  tenantId: char('tenant_id', { length: 26 }).references(() => tenants.id, { onDelete: 'cascade' }),
  userId: char('user_id', { length: 26 }).notNull().references(() => users.id, { onDelete: 'cascade' }),
  permissionId: char('permission_id', { length: 26 }).notNull().references(() => permissions.id, { onDelete: 'cascade' }),
  grantedAt: timestamp('granted_at', { withTimezone: true }).notNull().defaultNow(),
  grantedBy: char('granted_by', { length: 26 }).references(() => users.id, { onDelete: 'set null' }),
  expiresAt: timestamp('expires_at', { withTimezone: true }),
  ...addAuditFields(),
}, (table) => {
  return {
    pk: primaryKey(table.tenantId, table.userId, table.permissionId),
    userIdIdx: index('idx_user_permissions_user_id').on(table.userId),
    permissionIdIdx: index('idx_user_permissions_permission_id').on(table.permissionId),
    grantedByIdx: index('idx_user_permissions_granted_by').on(table.grantedBy),
  };
});

// Role Inheritance table
export const roleInheritance = pgTable('role_inheritance', {
  tenantId: char('tenant_id', { length: 26 }).references(() => tenants.id, { onDelete: 'cascade' }),
  childRoleId: char('child_role_id', { length: 26 }).notNull().references(() => roles.id, { onDelete: 'cascade' }),
  parentRoleId: char('parent_role_id', { length: 26 }).notNull().references(() => roles.id, { onDelete: 'cascade' }),
  grantedAt: timestamp('granted_at', { withTimezone: true }).notNull().defaultNow(),
  grantedBy: char('granted_by', { length: 26 }).references(() => users.id, { onDelete: 'set null' }),
  ...addAuditFields(),
}, (table) => {
  return {
    pk: primaryKey(table.tenantId, table.childRoleId, table.parentRoleId),
    childRoleIdIdx: index('idx_role_inheritance_child_role_id').on(table.childRoleId),
    parentRoleIdIdx: index('idx_role_inheritance_parent_role_id').on(table.parentRoleId),
    grantedByIdx: index('idx_role_inheritance_granted_by').on(table.grantedBy),
  };
});

// Permission Groups table
export const permissionGroups = pgTable('permission_groups', {
  id: char('id', { length: 26 }).primaryKey().$defaultFn(generateUlid),
  tenantId: char('tenant_id', { length: 26 }).references(() => tenants.id, { onDelete: 'cascade' }),
  name: varchar('name', { length: 100 }).notNull(),
  description: text('description'),
  parentId: char('parent_id', { length: 26 }),
  order: integer('order').default(0),
  ...addAuditFields(),
}, (table) => {
  return {
    tenantIdIdx: index('idx_permission_groups_tenant_id').on(table.tenantId),
    nameIdx: index('idx_permission_groups_name').on(table.name),
    uniqueNamePerTenant: uniqueIndex('unique_permission_group_name_tenant_id').on(table.name, table.tenantId),
    parentIdIdx: index('idx_permission_groups_parent_id').on(table.parentId),
    orderIdx: index('idx_permission_groups_order').on(table.order),
  };
});

// Define Permission Group type
export type PermissionGroup = typeof permissionGroups.$inferSelect;
export type NewPermissionGroup = typeof permissionGroups.$inferInsert;

// Add self-reference for permission groups parent ID
sql`ALTER TABLE ${permissionGroups} ADD CONSTRAINT permission_groups_parent_id_fkey FOREIGN KEY (parent_id) REFERENCES ${permissionGroups} (id) ON DELETE SET NULL`;

// Permission to Group mapping
export const permissionGroupMappings = pgTable('permission_group_mappings', {
  permissionId: char('permission_id', { length: 26 }).notNull().references(() => permissions.id, { onDelete: 'cascade' }),
  groupId: char('group_id', { length: 26 }).notNull().references(() => permissionGroups.id, { onDelete: 'cascade' }),
  order: integer('order').default(0),
  ...addAuditFields(),
}, (table) => {
  return {
    pk: primaryKey(table.permissionId, table.groupId),
    permissionIdIdx: index('idx_permission_group_mappings_permission_id').on(table.permissionId),
    groupIdIdx: index('idx_permission_group_mappings_group_id').on(table.groupId),
    orderIdx: index('idx_permission_group_mappings_order').on(table.order),
  };
});

// Conditional Permissions table
export const conditionalPermissions = pgTable('conditional_permissions', {
  id: char('id', { length: 26 }).primaryKey().$defaultFn(generateUlid),
  tenantId: char('tenant_id', { length: 26 }).references(() => tenants.id, { onDelete: 'cascade' }),
  roleId: char('role_id', { length: 26 }).notNull().references(() => roles.id, { onDelete: 'cascade' }),
  permissionId: char('permission_id', { length: 26 }).notNull().references(() => permissions.id, { onDelete: 'cascade' }),
  condition: jsonb('condition').$type<{
    type: string;
    field?: string;
    operator?: string;
    value?: any;
    conditions?: Array<any>;
  }>().notNull(),
  description: text('description'),
  active: boolean('active').default(true),
  priority: integer('priority').default(0),
  ...addAuditFields(),
}, (table) => {
  return {
    tenantIdIdx: index('idx_conditional_permissions_tenant_id').on(table.tenantId),
    roleIdIdx: index('idx_conditional_permissions_role_id').on(table.roleId),
    permissionIdIdx: index('idx_conditional_permissions_permission_id').on(table.permissionId),
    uniqueRolePermission: uniqueIndex('idx_conditional_permissions_role_permission').on(table.roleId, table.permissionId),
    activeIdx: index('idx_conditional_permissions_active').on(table.active),
    priorityIdx: index('idx_conditional_permissions_priority').on(table.priority),
  };
});

// Define Conditional Permission type
export type ConditionalPermission = typeof conditionalPermissions.$inferSelect;
export type NewConditionalPermission = typeof conditionalPermissions.$inferInsert;

// Permission Policies table
export const permissionPolicies = pgTable('permission_policies', {
  id: char('id', { length: 26 }).primaryKey().$defaultFn(generateUlid),
  tenantId: char('tenant_id', { length: 26 }).references(() => tenants.id, { onDelete: 'cascade' }),
  name: varchar('name', { length: 100 }).notNull(),
  description: text('description'),
  active: boolean('active').default(true),
  priority: integer('priority').default(0),
  rules: jsonb('rules').$type<Array<{
    resource: string;
    action: string;
    effect: 'allow' | 'deny';
    condition?: Record<string, any>;
  }>>().notNull(),
  ...addAuditFields(),
}, (table) => {
  return {
    tenantIdIdx: index('idx_permission_policies_tenant_id').on(table.tenantId),
    activeIdx: index('idx_permission_policies_active').on(table.active),
    uniqueNamePerTenant: uniqueIndex('unique_permission_policy_name_tenant_id').on(table.name, table.tenantId),
    priorityIdx: index('idx_permission_policies_priority').on(table.priority),
  };
});

// Define Permission Policy type
export type PermissionPolicy = typeof permissionPolicies.$inferSelect;
export type NewPermissionPolicy = typeof permissionPolicies.$inferInsert;

// Role Policy Assignments
export const rolePolicyAssignments = pgTable('role_policy_assignments', {
  tenantId: char('tenant_id', { length: 26 }).references(() => tenants.id, { onDelete: 'cascade' }),
  roleId: char('role_id', { length: 26 }).notNull().references(() => roles.id, { onDelete: 'cascade' }),
  policyId: char('policy_id', { length: 26 }).notNull().references(() => permissionPolicies.id, { onDelete: 'cascade' }),
  grantedAt: timestamp('granted_at', { withTimezone: true }).notNull().defaultNow(),
  grantedBy: char('granted_by', { length: 26 }).references(() => users.id, { onDelete: 'set null' }),
  ...addAuditFields(),
}, (table) => {
  return {
    pk: primaryKey(table.tenantId, table.roleId, table.policyId),
    roleIdIdx: index('idx_role_policy_assignments_role_id').on(table.roleId),
    policyIdIdx: index('idx_role_policy_assignments_policy_id').on(table.policyId),
    tenantIdIdx: index('idx_role_policy_assignments_tenant_id').on(table.tenantId),
    grantedByIdx: index('idx_role_policy_assignments_granted_by').on(table.grantedBy),
  };
});

// Password reset tokens
export const passwordResetTokens = pgTable('password_reset_tokens', {
  id: char('id', { length: 26 }).primaryKey().$defaultFn(generateUlid),
  tenantId: char('tenant_id', { length: 26 }).references(() => tenants.id, { onDelete: 'cascade' }),
  userId: char('user_id', { length: 26 }).notNull().references(() => users.id, { onDelete: 'cascade' }),
  token: varchar('token', { length: 255 }).notNull(),
  expiresAt: timestamp('expires_at', { withTimezone: true }).notNull(),
  used: boolean('used').default(false),
  ...addAuditFields(),
}, (table) => {
  return {
    tenantIdIdx: index('idx_password_reset_tokens_tenant_id').on(table.tenantId),
    userIdIdx: index('idx_password_reset_tokens_user_id').on(table.userId),
    tokenIdx: index('idx_password_reset_tokens_token').on(table.token),
    usedIdx: index('idx_password_reset_tokens_used').on(table.used),
  };
});

// SSO Providers
export const ssoProviders = pgTable('sso_providers', {
  id: char('id', { length: 26 }).primaryKey().$defaultFn(generateUlid),
  tenantId: char('tenant_id', { length: 26 }).notNull().references(() => tenants.id, { onDelete: 'cascade' }),
  name: varchar('name', { length: 50 }).notNull(),
  provider: varchar('provider', { length: 50 }).notNull(), // 'google', 'github', 'okta', etc.
  clientId: char('client_id', { length: 255 }).notNull(),
  clientSecret: varchar('client_secret', { length: 255 }).notNull(),
  configJson: text('config_json').default('{}'), // Additional provider-specific configuration
  active: boolean('active').default(true),
  isOidc: boolean('is_oidc').default(false), // Whether this provider uses OIDC
  issuerUrl: varchar('issuer_url', { length: 255 }), // OIDC issuer URL
  discoveryUrl: varchar('discovery_url', { length: 255 }), // OIDC discovery URL
  authorizationEndpoint: varchar('authorization_endpoint', { length: 255 }), // OAuth/OIDC authorization endpoint
  tokenEndpoint: varchar('token_endpoint', { length: 255 }), // OAuth/OIDC token endpoint
  userInfoEndpoint: varchar('userinfo_endpoint', { length: 255 }), // OAuth/OIDC user info endpoint
  jwksUri: varchar('jwks_uri', { length: 255 }), // OIDC JWKS URI for token validation
  endSessionEndpoint: varchar('end_session_endpoint', { length: 255 }), // OIDC logout endpoint
  deviceAuthorizationEndpoint: varchar('device_authorization_endpoint', { length: 255 }), // OAuth 2.0 device authorization endpoint
  revocationEndpoint: varchar('revocation_endpoint', { length: 255 }), // OAuth 2.0 token revocation endpoint
  supportedFlows: jsonb('supported_flows').default('["authorization_code"]'), // Array of supported OAuth flows
  ...addAuditFields(),
}, (table) => {
  return {
    tenantIdIdx: index('idx_sso_providers_tenant_id').on(table.tenantId),
    activeIdx: index('idx_sso_providers_active').on(table.active),
    providerIdx: index('idx_sso_providers_provider').on(table.provider),
    nameIdx: index('idx_sso_providers_name').on(table.name),
    uniqueNameTenantIdx: uniqueIndex('idx_sso_providers_name_tenant').on(table.name, table.tenantId),
  };
});

// Define SSO Provider type
export type SSOProvider = typeof ssoProviders.$inferSelect;
export type NewSSOProvider = typeof ssoProviders.$inferInsert;

// OAuth States
export const oauthStates = pgTable('oauth_states', {
  id: char('id', { length: 26 }).primaryKey().$defaultFn(generateUlid),
  tenantId: char('tenant_id', { length: 26 }).notNull().references(() => tenants.id, { onDelete: 'cascade' }),
  state: varchar('state', { length: 255 }).notNull().unique(),
  providerId: char('provider_id', { length: 26 }).notNull().references(() => ssoProviders.id, { onDelete: 'cascade' }),
  redirectUrl: text('redirect_url'),
  codeVerifier: varchar('code_verifier', { length: 255 }), // For PKCE
  nonce: varchar('nonce', { length: 255 }), // For OIDC
  expiresAt: timestamp('expires_at', { withTimezone: true }).notNull(),
  ...addAuditFields(),
}, (table) => {
  return {
    tenantIdIdx: index('idx_oauth_states_tenant_id').on(table.tenantId),
    providerIdIdx: index('idx_oauth_states_provider_id').on(table.providerId),
    stateIdx: index('idx_oauth_states_state').on(table.state),
  };
});

// Define OAuth State type
export type OAuthState = typeof oauthStates.$inferSelect;
export type NewOAuthState = typeof oauthStates.$inferInsert;

// OAuth Device Codes
export const oauthDeviceCodes = pgTable('oauth_device_codes', {
  id: char('id', { length: 26 }).primaryKey().$defaultFn(generateUlid),
  tenantId: char('tenant_id', { length: 26 }).notNull().references(() => tenants.id, { onDelete: 'cascade' }),
  deviceCode: varchar('device_code', { length: 255 }).notNull().unique(),
  userCode: varchar('user_code', { length: 20 }).notNull().unique(),
  verificationUri: varchar('verification_uri', { length: 255 }).notNull(),
  verificationUriComplete: varchar('verification_uri_complete', { length: 512 }),
  providerId: char('provider_id', { length: 26 }).notNull().references(() => ssoProviders.id, { onDelete: 'cascade' }),
  userId: char('user_id', { length: 26 }).references(() => users.id, { onDelete: 'cascade' }),
  scope: varchar('scope', { length: 255 }),
  status: varchar('status', { length: 20 }).notNull().default('pending'), // pending, authorized, expired, used
  expiresAt: timestamp('expires_at', { withTimezone: true }).notNull(),
  ...addAuditFields(),
}, (table) => {
  return {
    tenantIdIdx: index('idx_oauth_device_codes_tenant_id').on(table.tenantId),
    userIdIdx: index('idx_oauth_device_codes_user_id').on(table.userId),
    providerIdIdx: index('idx_oauth_device_codes_provider_id').on(table.providerId),
    statusIdx: index('idx_oauth_device_codes_status').on(table.status),
    deviceCodeIdx: index('idx_oauth_device_codes_device_code').on(table.deviceCode),
    userCodeIdx: index('idx_oauth_device_codes_user_code').on(table.userCode),
  };
});

// Define OAuth Device Code type
export type OAuthDeviceCode = typeof oauthDeviceCodes.$inferSelect;
export type NewOAuthDeviceCode = typeof oauthDeviceCodes.$inferInsert;

// MFA Settings
export const mfaSettings = pgTable('mfa_settings', {
  id: char('id', { length: 26 }).primaryKey().$defaultFn(generateUlid),
  tenantId: char('tenant_id', { length: 26 }).references(() => tenants.id, { onDelete: 'cascade' }),
  userId: char('user_id', { length: 26 }).notNull().references(() => users.id, { onDelete: 'cascade' }),
  enabled: boolean('enabled').notNull().default(false),
  required: boolean('required').notNull().default(false),
  preferredMethod: varchar('preferred_method', { length: 20 }),
  backupCodes: jsonb('backup_codes'),
  rememberDeviceToken: varchar('remember_device_token', { length: 64 }),
  rememberDeviceExpires: timestamp('remember_device_expires', { withTimezone: true }),
  ...addAuditFields(),
}, (table) => {
  return {
    tenantIdIdx: index('idx_mfa_settings_tenant_id').on(table.tenantId),
    userIdIdx: index('idx_mfa_settings_user_id').on(table.userId),
    uniqueUserIdx: uniqueIndex('idx_mfa_settings_unique_user').on(table.userId),
    enabledIdx: index('idx_mfa_settings_enabled').on(table.enabled),
    requiredIdx: index('idx_mfa_settings_required').on(table.required),
    uniqueUserTenantIdx: uniqueIndex('idx_mfa_settings_unique_user_tenant').on(table.userId, table.tenantId),
  };
});

// TOTP (Time-based One-Time Password) for MFA
export const totpDevices = pgTable('totp_devices', {
  id: char('id', { length: 26 }).primaryKey().$defaultFn(generateUlid),
  tenantId: char('tenant_id', { length: 26 }).references(() => tenants.id, { onDelete: 'cascade' }),
  userId: char('user_id', { length: 26 }).notNull().references(() => users.id, { onDelete: 'cascade' }),
  name: varchar('name', { length: 100 }),
  secret: varchar('secret', { length: 100 }).notNull(),
  verified: boolean('verified').notNull().default(false),
  lastUsed: timestamp('last_used'),
  ...addAuditFields(),
}, (table) => {
  return {
    tenantIdIdx: index('idx_totp_devices_tenant_id').on(table.tenantId),
    userIdIdx: index('idx_totp_devices_user_id').on(table.userId),
    verifiedIdx: index('idx_totp_devices_verified').on(table.verified),
    lastUsedIdx: index('idx_totp_devices_last_used').on(table.lastUsed),
    uniqueUserNameTenantIdx: uniqueIndex('idx_totp_devices_unique_user_name_tenant').on(table.userId, table.name, table.tenantId),
  };
});

// SMS-based MFA
export const smsDevices = pgTable('sms_devices', {
  id: char('id', { length: 26 }).primaryKey().$defaultFn(generateUlid),
  tenantId: char('tenant_id', { length: 26 }).references(() => tenants.id, { onDelete: 'cascade' }),
  userId: char('user_id', { length: 26 }).notNull().references(() => users.id, { onDelete: 'cascade' }),
  phoneNumber: varchar('phone_number', { length: 20 }).notNull(),
  name: varchar('name', { length: 100 }),
  verified: boolean('verified').notNull().default(false),
  lastUsed: timestamp('last_used'),
  ...addAuditFields(),
}, (table) => {
  return {
    tenantIdIdx: index('idx_sms_devices_tenant_id').on(table.tenantId),
    userIdIdx: index('idx_sms_devices_user_id').on(table.userId),
    phoneNumberIdx: index('idx_sms_devices_phone_number').on(table.phoneNumber),
    verifiedIdx: index('idx_sms_devices_verified').on(table.verified),
    lastUsedIdx: index('idx_sms_devices_last_used').on(table.lastUsed),
    uniqueUserPhoneTenantIdx: uniqueIndex('idx_sms_devices_unique_user_phone_tenant').on(table.userId, table.phoneNumber, table.tenantId),
  };
});

// MFA Verification Codes
export const mfaVerificationCodes = pgTable('mfa_verification_codes', {
  id: char('id', { length: 26 }).primaryKey().$defaultFn(generateUlid),
  tenantId: char('tenant_id', { length: 26 }).references(() => tenants.id, { onDelete: 'cascade' }),
  userId: char('user_id', { length: 26 }).notNull().references(() => users.id, { onDelete: 'cascade' }),
  code: text('code').notNull(),
  method: varchar('method', { length: 20 }).notNull(), // 'totp', 'sms', 'email', 'backup', 'webauthn'
  expiresAt: timestamp('expires_at', { withTimezone: true }).notNull(),
  isUsed: boolean('is_used').notNull().default(false),
  ...addAuditFields(),
}, (table) => {
  return {
    tenantIdIdx: index('idx_mfa_verification_codes_tenant_id').on(table.tenantId),
    userIdIdx: index('idx_mfa_verification_codes_user_id').on(table.userId),
    isUsedIdx: index('idx_mfa_verification_codes_is_used').on(table.isUsed),
    methodIdx: index('idx_mfa_verification_codes_method').on(table.method),
  };
});

// Define MFA Verification Code type
export type MfaVerificationCode = typeof mfaVerificationCodes.$inferSelect;
export type NewMfaVerificationCode = typeof mfaVerificationCodes.$inferInsert;

// WebAuthn Credentials
export const webauthnCredentials = pgTable('webauthn_credentials', {
  id: char('id', { length: 26 }).primaryKey().$defaultFn(generateUlid),
  tenantId: char('tenant_id', { length: 26 }).references(() => tenants.id, { onDelete: 'cascade' }),
  userId: char('user_id', { length: 26 }).notNull().references(() => users.id, { onDelete: 'cascade' }),
  credentialId: text('credential_id').notNull().unique(),
  publicKey: text('public_key').notNull(),
  counter: integer('counter').notNull().default(0),
  name: text('name').notNull(),
  transports: jsonb('transports'),
  lastUsed: timestamp('last_used'),
  ...addAuditFields(),
}, (table) => {
  return {
    tenantIdIdx: index('idx_webauthn_credentials_tenant_id').on(table.tenantId),
    userIdIdx: index('idx_webauthn_credentials_user_id').on(table.userId),
    credentialIdIdx: index('idx_webauthn_credentials_credential_id').on(table.credentialId),
    lastUsedIdx: index('idx_webauthn_credentials_last_used').on(table.lastUsed),
    nameIdx: index('idx_webauthn_credentials_name').on(table.name),
  };
});

// WebAuthn Challenges
export const webauthnChallenges = pgTable('webauthn_challenges', {
  id: char('id', { length: 26 }).primaryKey().$defaultFn(generateUlid),
  tenantId: char('tenant_id', { length: 26 }).references(() => tenants.id, { onDelete: 'cascade' }),
  userId: char('user_id', { length: 26 }).references(() => users.id, { onDelete: 'cascade' }),
  challenge: text('challenge').notNull(),
  expiresAt: timestamp('expires_at', { withTimezone: true }).notNull(),
  ...addAuditFields(),
}, (table) => {
  return {
    tenantIdIdx: index('idx_webauthn_challenges_tenant_id').on(table.tenantId),
    userIdIdx: index('idx_webauthn_challenges_user_id').on(table.userId),
    challengeIdx: index('idx_webauthn_challenges_challenge').on(table.challenge),
  };
});

// Tenant Role Templates
export const tenantRoleTemplates = pgTable('tenant_role_templates', {
  id: char('id', { length: 26 }).primaryKey().$defaultFn(generateUlid),
  tenantId: char('tenant_id', { length: 26 }).references(() => tenants.id, { onDelete: 'cascade' }),
  name: varchar('name', { length: 100 }).notNull(),
  description: text('description'),
  permissions: jsonb('permissions').default('[]'),
  isDefault: boolean('is_default').default(false),
  isInheritable: boolean('is_inheritable').default(false),
  ...addAuditFields(),
}, (table) => {
  return {
    tenantIdIdx: index('idx_tenant_role_templates_tenant_id').on(table.tenantId),
    nameIdx: index('idx_tenant_role_templates_name').on(table.name),
    isDefaultIdx: index('idx_tenant_role_templates_is_default').on(table.isDefault),
    uniqueNameTenantIdx: uniqueIndex('idx_tenant_role_templates_name_tenant').on(table.name, table.tenantId),
  };
});

// Define Tenant Role Template type
export type TenantRoleTemplate = typeof tenantRoleTemplates.$inferSelect;
export type NewTenantRoleTemplate = typeof tenantRoleTemplates.$inferInsert;

// Tenant Role Template Mappings
export const tenantRoleTemplateMappings = pgTable('tenant_role_template_mappings', {
  id: char('id', { length: 26 }).primaryKey().$defaultFn(generateUlid),
  tenantId: char('tenant_id', { length: 26 }).notNull().references(() => tenants.id, { onDelete: 'cascade' }),
  templateId: char('template_id', { length: 26 }).notNull().references(() => tenantRoleTemplates.id, { onDelete: 'cascade' }),
  ...addAuditFields(),
}, (table) => {
  return {
    tenantIdIdx: index('idx_tenant_role_template_mappings_tenant_id').on(table.tenantId),
    templateIdIdx: index('idx_tenant_role_template_mappings_template_id').on(table.templateId),
    uniqueTenantTemplateIdx: uniqueIndex('idx_tenant_role_template_mappings_tenant_template').on(table.tenantId, table.templateId),
  };
});

// Define Tenant Role Template Mapping type
export type TenantRoleTemplateMapping = typeof tenantRoleTemplateMappings.$inferSelect;
export type NewTenantRoleTemplateMapping = typeof tenantRoleTemplateMappings.$inferInsert;

// Refresh tokens table
export const refreshTokens = pgTable('refresh_tokens', {
  id: char('id', { length: 26 }).primaryKey().$defaultFn(generateUlid),
  tenantId: char('tenant_id', { length: 26 }).references(() => tenants.id, { onDelete: 'cascade' }),
  token: varchar('token', { length: 255 }).notNull().unique(),
  userId: char('user_id', { length: 26 }).notNull().references(() => users.id, { onDelete: 'cascade' }),
  expiresAt: timestamp('expires_at').notNull(),
  isRevoked: boolean('is_revoked').notNull().default(false),
  family: varchar('family', { length: 64 }).notNull(), // Token family for rotation tracking
  createdByIp: char('created_by_ip', { length: 45 }),
  revokedAt: timestamp('revoked_at'),
  revokedByIp: varchar('revoked_by_ip', { length: 45 }),
  replacedByToken: varchar('replaced_by_token', { length: 255 }),
  ...addAuditFields(),
}, (table) => {
  return {
    tenantIdIdx: index('idx_refresh_tokens_tenant_id').on(table.tenantId),
    userIdIdx: index('idx_refresh_tokens_user_id').on(table.userId),
    familyIdx: index('idx_refresh_tokens_family').on(table.family),
    isRevokedIdx: index('idx_refresh_tokens_is_revoked').on(table.isRevoked),
    tokenIdx: index('idx_refresh_tokens_token').on(table.token),
  };
});

// User Sessions table
export const userSessions = pgTable('user_sessions', {
  id: char('id', { length: 26 }).primaryKey().$defaultFn(generateUlid),
  sessionId: varchar('session_id', { length: 255 }).notNull().unique(),
  tenantId: char('tenant_id', { length: 26 }).references(() => tenants.id, { onDelete: 'cascade' }),
  userId: char('user_id', { length: 26 }).notNull().references(() => users.id, { onDelete: 'cascade' }),
  isActive: boolean('is_active').notNull().default(true),
  ipAddress: varchar('ip_address', { length: 45 }),
  userAgent: text('user_agent'),
  deviceId: varchar('device_id', { length: 255 }),
  deviceName: varchar('device_name', { length: 255 }),
  deviceType: varchar('device_type', { length: 50 }),
  location: varchar('location', { length: 255 }),
  lastActivityAt: timestamp('last_activity_at', { withTimezone: true }),
  expiresAt: timestamp('expires_at', { withTimezone: true }).notNull(),
  metadata: jsonb('metadata').default('{}'),
  ...addAuditFields(),
}, (table) => {
  return {
    tenantIdIdx: index('idx_user_sessions_tenant_id').on(table.tenantId),
    userIdIdx: index('idx_user_sessions_user_id').on(table.userId),
    sessionIdIdx: index('idx_user_sessions_session_id').on(table.sessionId),
    isActiveIdx: index('idx_user_sessions_is_active').on(table.isActive),
    ipAddressIdx: index('idx_user_sessions_ip_address').on(table.ipAddress),
    deviceIdIdx: index('idx_user_sessions_device_id').on(table.deviceId),
    deviceTypeIdx: index('idx_user_sessions_device_type').on(table.deviceType),
    expiresAtIdx: index('idx_user_sessions_expires_at').on(table.expiresAt),
    lastActivityAtIdx: index('idx_user_sessions_last_activity_at').on(table.lastActivityAt),
  };
});

// Define UserSession type
export type UserSession = typeof userSessions.$inferSelect;
export type NewUserSession = typeof userSessions.$inferInsert;

// User Devices table
export const userDevices = pgTable('user_devices', {
  id: char('id', { length: 26 }).primaryKey().$defaultFn(generateUlid),
  tenantId: char('tenant_id', { length: 26 }).references(() => tenants.id, { onDelete: 'cascade' }),
  userId: char('user_id', { length: 26 }).notNull().references(() => users.id, { onDelete: 'cascade' }),
  deviceId: varchar('device_id', { length: 255 }).notNull(),
  deviceName: varchar('device_name', { length: 255 }),
  deviceType: varchar('device_type', { length: 50 }),
  browserName: varchar('browser_name', { length: 100 }),
  browserVersion: varchar('browser_version', { length: 50 }),
  osName: varchar('os_name', { length: 100 }),
  osVersion: varchar('os_version', { length: 50 }),
  isMobile: boolean('is_mobile').default(false),
  isTablet: boolean('is_tablet').default(false),
  isDesktop: boolean('is_desktop').default(false),
  screenResolution: varchar('screen_resolution', { length: 50 }),
  timezone: varchar('timezone', { length: 50 }),
  language: varchar('language', { length: 10 }),
  lastSeenAt: timestamp('last_seen_at', { withTimezone: true }),
  firstSeenAt: timestamp('first_seen_at', { withTimezone: true }),
  ipAddress: varchar('ip_address', { length: 45 }),
  location: varchar('location', { length: 255 }),
  isTrusted: boolean('is_trusted').default(false),
  isBlocked: boolean('is_blocked').default(false),
  metadata: jsonb('metadata').default('{}'),
  ...addAuditFields(),
}, (table) => {
  return {
    tenantIdIdx: index('idx_user_devices_tenant_id').on(table.tenantId),
    userIdIdx: index('idx_user_devices_user_id').on(table.userId),
    deviceIdIdx: index('idx_user_devices_device_id').on(table.deviceId),
    deviceTypeIdx: index('idx_user_devices_device_type').on(table.deviceType),
    isTrustedIdx: index('idx_user_devices_is_trusted').on(table.isTrusted),
    isBlockedIdx: index('idx_user_devices_is_blocked').on(table.isBlocked),
    lastSeenAtIdx: index('idx_user_devices_last_seen_at').on(table.lastSeenAt),
    uniqueUserDeviceIdx: uniqueIndex('idx_user_devices_user_device').on(table.userId, table.deviceId),
  };
});

// Define UserDevice type
export type UserDevice = typeof userDevices.$inferSelect;
export type NewUserDevice = typeof userDevices.$inferInsert;

// Audit logs table
export const auditLogs = pgTable('audit_logs', {
  id: char('id', { length: 26 }).primaryKey().$defaultFn(generateUlid),
  tenantId: char('tenant_id', { length: 26 }).references(() => tenants.id, { onDelete: 'cascade' }),
  userId: char('user_id', { length: 26 }).references(() => users.id, { onDelete: 'set null' }),
  action: varchar('action', { length: 100 }).notNull(),
  resource: varchar('resource', { length: 100 }),
  resourceId: varchar('resource_id', { length: 100 }),
  details: jsonb('details').default('{}'),
  ipAddress: varchar('ip_address', { length: 45 }),
  userAgent: text('user_agent'),
  timestamp: timestamp('timestamp', { withTimezone: true }).notNull().defaultNow(),
  success: boolean('success').default(true),
  errorMessage: text('error_message'),
  sessionId: varchar('session_id', { length: 255 }),
  requestId: varchar('request_id', { length: 255 }),
  ...addAuditFields(),
}, (table) => {
  return {
    tenantIdIdx: index('idx_audit_logs_tenant_id').on(table.tenantId),
    userIdIdx: index('idx_audit_logs_user_id').on(table.userId),
    actionIdx: index('idx_audit_logs_action').on(table.action),
    resourceIdx: index('idx_audit_logs_resource').on(table.resource),
    resourceIdIdx: index('idx_audit_logs_resource_id').on(table.resourceId),
    timestampIdx: index('idx_audit_logs_timestamp').on(table.timestamp),
    successIdx: index('idx_audit_logs_success').on(table.success),
    sessionIdIdx: index('idx_audit_logs_session_id').on(table.sessionId),
    requestIdIdx: index('idx_audit_logs_request_id').on(table.requestId),
  };
});

// Define AuditLog type
export type AuditLog = typeof auditLogs.$inferSelect;
export type NewAuditLog = typeof auditLogs.$inferInsert;

// Token blacklist for revoked access tokens
export const tokenBlacklist = pgTable('token_blacklist', {
  id: char('id', { length: 26 }).primaryKey().$defaultFn(generateUlid),
  tenantId: char('tenant_id', { length: 26 }).references(() => tenants.id, { onDelete: 'cascade' }),
  jti: varchar('jti', { length: 255 }).notNull().unique(),
  expiresAt: timestamp('expires_at').notNull(),
  userId: char('user_id', { length: 26 }).references(() => users.id, { onDelete: 'cascade' }),
  tokenType: varchar('token_type', { length: 20 }).default('access'),
  reason: varchar('reason', { length: 100 }),
  revokedByIp: varchar('revoked_by_ip', { length: 45 }),
  issuedAt: timestamp('issued_at'),
  audience: varchar('audience', { length: 255 }),
  scope: varchar('scope', { length: 255 }),
  ...addAuditFields(),
}, (table) => {
  return {
    tenantIdIdx: index('idx_token_blacklist_tenant_id').on(table.tenantId),
    jtiIdx: index('idx_token_blacklist_jti').on(table.jti),
    userIdIdx: index('idx_token_blacklist_user_id').on(table.userId),
    tokenTypeIdx: index('idx_token_blacklist_token_type').on(table.tokenType),
    audienceIdx: index('idx_token_blacklist_audience').on(table.audience),
    scopeIdx: index('idx_token_blacklist_scope').on(table.scope),
  };
});

export const loginAttempts = pgTable('login_attempts', {
  id: char('id', { length: 26 }).primaryKey().$defaultFn(generateUlid),
  tenantId: char('tenant_id', { length: 26 }).references(() => tenants.id, { onDelete: 'cascade' }),
  userId: char('user_id', { length: 26 }).notNull().references(() => users.id, { onDelete: 'cascade' }),
  success: boolean('success').notNull().default(false),
  ipAddress: varchar('ip_address', { length: 45 }),
  userAgent: text('user_agent'),
  geoCountry: varchar('geo_country', { length: 2 }),
  geoRegion: varchar('geo_region', { length: 100 }),
  geoCity: varchar('geo_city', { length: 100 }),
  ...addAuditFields(),
}, (table) => {
  return {
    tenantIdIdx: index('idx_login_attempts_tenant_id').on(table.tenantId),
    userIdIdx: index('idx_login_attempts_user_id').on(table.userId),
    successIdx: index('idx_login_attempts_success').on(table.success),
    ipAddressIdx: index('idx_login_attempts_ip_address').on(table.ipAddress),
    geoCountryIdx: index('idx_login_attempts_geo_country').on(table.geoCountry),
  };
});

// Notification templates
export const notificationTemplates = pgTable('notification_templates', {
  id: char('id', { length: 26 }).primaryKey().$defaultFn(generateUlid),
  tenantId: char('tenant_id', { length: 26 }).references(() => tenants.id, { onDelete: 'cascade' }),
  name: varchar('name', { length: 100 }).notNull(),
  description: text('description'),
  type: varchar('type', { length: 50 }).notNull(), // 'email', 'sms', 'in-app'
  subject: varchar('subject', { length: 255 }),
  content: text('content').notNull(),
  variables: jsonb('variables').default('[]'),
  isSystem: boolean('is_system').default(false),
  active: boolean('active').default(true),
  category: varchar('category', { length: 100 }),
  ...addAuditFields(),
}, (table) => {
  return {
    tenantIdIdx: index('idx_notification_templates_tenant_id').on(table.tenantId),
    nameIdx: index('idx_notification_templates_name').on(table.name),
    typeIdx: index('idx_notification_templates_type').on(table.type),
    isSystemIdx: index('idx_notification_templates_is_system').on(table.isSystem),
    activeIdx: index('idx_notification_templates_active').on(table.active),
    categoryIdx: index('idx_notification_templates_category').on(table.category),
    uniqueNameTenantIdx: uniqueIndex('idx_notification_templates_name_tenant').on(table.name, table.tenantId),
  };
});

// Define Notification Template type
export type NotificationTemplate = typeof notificationTemplates.$inferSelect;
export type NewNotificationTemplate = typeof notificationTemplates.$inferInsert;

// User notifications
export const notifications = pgTable('notifications', {
  id: char('id', { length: 26 }).primaryKey().$defaultFn(generateUlid),
  tenantId: char('tenant_id', { length: 26 }).references(() => tenants.id, { onDelete: 'cascade' }),
  userId: char('user_id', { length: 26 }).notNull().references(() => users.id, { onDelete: 'cascade' }),
  templateId: char('template_id', { length: 26 }).references(() => notificationTemplates.id, { onDelete: 'set null' }),
  title: varchar('title', { length: 255 }).notNull(),
  content: text('content').notNull(),
  message: text('message'), // Additional field for compatibility
  type: varchar('type', { length: 50 }).notNull(), // 'info', 'warning', 'error', 'success'
  status: varchar('status', { length: 20 }).default('unread').notNull(), // 'unread', 'read'
  isRead: boolean('is_read').default(false).notNull(), // Additional boolean flag for read status
  metadata: jsonb('metadata').default('{}'),
  data: jsonb('data').default('{}'), // Additional structured data
  readAt: timestamp('read_at'),
  expiresAt: timestamp('expires_at'),
  ...addAuditFields(),
}, (table) => {
  return {
    tenantIdIdx: index('idx_notifications_tenant_id').on(table.tenantId),
    userIdIdx: index('idx_notifications_user_id').on(table.userId),
    statusIdx: index('idx_notifications_status').on(table.status),
    isReadIdx: index('idx_notifications_is_read').on(table.isRead),
    typeIdx: index('idx_notifications_type').on(table.type),
  };
});

// Define Notification type
export type Notification = typeof notifications.$inferSelect;
export type NewNotification = typeof notifications.$inferInsert;

// Notification channels
export const notificationChannels = pgTable('notification_channels', {
  id: char('id', { length: 26 }).primaryKey().$defaultFn(generateUlid),
  tenantId: char('tenant_id', { length: 26 }).references(() => tenants.id, { onDelete: 'cascade' }),
  userId: char('user_id', { length: 26 }).notNull().references(() => users.id, { onDelete: 'cascade' }),
  channel: varchar('channel', { length: 50 }).notNull(), // 'email', 'sms', 'push', 'in-app'
  enabled: boolean('enabled').default(true),
  configuration: jsonb('configuration').default('{}'), // Channel-specific configuration
  ...addAuditFields(),
}, (table) => {
  return {
    tenantIdIdx: index('idx_notification_channels_tenant_id').on(table.tenantId),
    userIdIdx: index('idx_notification_channels_user_id').on(table.userId),
    channelIdx: index('idx_notification_channels_channel').on(table.channel),
    enabledIdx: index('idx_notification_channels_enabled').on(table.enabled),
    uniqueUserChannelIdx: uniqueIndex('idx_notification_channels_user_channel').on(table.userId, table.channel),
    uniqueUserChannelTenantIdx: uniqueIndex('idx_notification_channels_user_channel_tenant').on(table.userId, table.channel, table.tenantId),
  };
});

// Define Notification Channel type
export type NotificationChannel = typeof notificationChannels.$inferSelect;
export type NewNotificationChannel = typeof notificationChannels.$inferInsert;

// Notification delivery records
export const notificationDeliveries = pgTable('notification_deliveries', {
  id: char('id', { length: 26 }).primaryKey().$defaultFn(generateUlid),
  tenantId: char('tenant_id', { length: 26 }).references(() => tenants.id, { onDelete: 'cascade' }),
  notificationId: char('notification_id', { length: 26 }).notNull().references(() => notifications.id, { onDelete: 'cascade' }),
  channel: varchar('channel', { length: 50 }).notNull(), // 'email', 'sms', 'push', 'in-app'
  status: varchar('status', { length: 20 }).default('pending').notNull(), // 'pending', 'sent', 'delivered', 'failed'
  error: text('error'),
  sentAt: timestamp('sent_at'),
  deliveredAt: timestamp('delivered_at'),
  userId: char('user_id', { length: 26 }).references(() => users.id, { onDelete: 'cascade' }),
  externalId: char('external_id', { length: 255 }),
  provider: varchar('provider', { length: 50 }),
  ...addAuditFields(),
}, (table) => {
  return {
    tenantIdIdx: index('idx_notification_deliveries_tenant_id').on(table.tenantId),
    notificationIdIdx: index('idx_notification_deliveries_notification_id').on(table.notificationId),
    channelIdx: index('idx_notification_deliveries_channel').on(table.channel),
    statusIdx: index('idx_notification_deliveries_status').on(table.status),
    userIdIdx: index('idx_notification_deliveries_user_id').on(table.userId),
    externalIdIdx: index('idx_notification_deliveries_external_id').on(table.externalId),
    providerIdx: index('idx_notification_deliveries_provider').on(table.provider),
  };
});

// Define Notification Delivery type
export type NotificationDelivery = typeof notificationDeliveries.$inferSelect;
export type NewNotificationDelivery = typeof notificationDeliveries.$inferInsert;

// User notification preferences
export const notificationPreferences = pgTable('notification_preferences', {
  id: char('id', { length: 26 }).primaryKey().$defaultFn(generateUlid),
  tenantId: char('tenant_id', { length: 26 }).references(() => tenants.id, { onDelete: 'cascade' }),
  userId: char('user_id', { length: 26 }).notNull().references(() => users.id, { onDelete: 'cascade' }),
  category: varchar('category', { length: 100 }).notNull(), // 'security', 'marketing', 'updates', etc.
  channels: jsonb('channels').default('[]'), // Array of enabled channels for this category
  enabled: boolean('enabled').default(true),
  ...addAuditFields(),
}, (table) => {
  return {
    tenantIdIdx: index('idx_notification_preferences_tenant_id').on(table.tenantId),
    userIdIdx: index('idx_notification_preferences_user_id').on(table.userId),
    categoryIdx: index('idx_notification_preferences_category').on(table.category),
    enabledIdx: index('idx_notification_preferences_enabled').on(table.enabled),
    uniqueUserTenantCategoryIdx: uniqueIndex('idx_notification_preferences_user_tenant_category').on(table.userId, table.tenantId, table.category),
  };
});

// Define Notification Preference type
export type NotificationPreference = typeof notificationPreferences.$inferSelect;
export type NewNotificationPreference = typeof notificationPreferences.$inferInsert;

// Add WebSocket devices table
export const notificationWebsocketDevices = pgTable('notification_websocket_devices', {
  id: char('id', { length: 26 }).primaryKey().$defaultFn(generateUlid),
  tenantId: char('tenant_id', { length: 26 }).references(() => tenants.id, { onDelete: 'cascade' }),
  userId: char('user_id', { length: 26 }).notNull().references(() => users.id, { onDelete: 'cascade' }),
  deviceToken: varchar('device_token', { length: 255 }).notNull().unique(),
  deviceName: varchar('device_name', { length: 255 }),
  deviceType: varchar('device_type', { length: 50 }),
  lastActiveAt: timestamp('last_active_at'),
  ...addAuditFields(),
}, (table) => {
  return {
    tenantIdIdx: index('idx_notification_websocket_devices_tenant_id').on(table.tenantId),
    userIdIdx: index('idx_notification_websocket_devices_user_id').on(table.userId),
    deviceTypeIdx: index('idx_notification_websocket_devices_device_type').on(table.deviceType),
  };
});

// Types
export type NotificationWebsocketDevice = typeof notificationWebsocketDevices.$inferSelect;
export type NewNotificationWebsocketDevice = typeof notificationWebsocketDevices.$inferInsert;

// User Preferences
export const userPreferences = pgTable('user_preferences', {
  id: char('id', { length: 26 }).primaryKey().$defaultFn(generateUlid),
  tenantId: char('tenant_id', { length: 26 }).references(() => tenants.id, { onDelete: 'cascade' }),
  userId: char('user_id', { length: 26 }).notNull().references(() => users.id, { onDelete: 'cascade' }),
  theme: varchar('theme', { length: 50 }).default('light'),
  language: varchar('language', { length: 10 }).default('en'),
  timezone: varchar('timezone', { length: 50 }).default('UTC'),
  dateFormat: varchar('date_format', { length: 20 }).default('YYYY-MM-DD'),
  timeFormat: varchar('time_format', { length: 20 }).default('HH:mm:ss'),
  defaultTenantId: char('default_tenant_id', { length: 26 }).references(() => tenants.id, { onDelete: 'set null' }),
  notifications: jsonb('notifications').default('{}'),
  accessibility: jsonb('accessibility').default('{}'),
  customSettings: jsonb('custom_settings').default('{}'),
  ...addAuditFields(),
}, (table) => {
  return {
    tenantIdIdx: index('idx_user_preferences_tenant_id').on(table.tenantId),
    userIdIdx: index('idx_user_preferences_user_id').on(table.userId),
    uniqueUserTenantIdx: uniqueIndex('idx_user_preferences_user_tenant').on(table.userId, table.tenantId),
    themeIdx: index('idx_user_preferences_theme').on(table.theme),
    languageIdx: index('idx_user_preferences_language').on(table.language),
    timezoneIdx: index('idx_user_preferences_timezone').on(table.timezone),
    defaultTenantIdIdx: index('idx_user_preferences_default_tenant_id').on(table.defaultTenantId),
  };
});

// Define User Preference type
export type UserPreference = typeof userPreferences.$inferSelect;
export type NewUserPreference = typeof userPreferences.$inferInsert;

// Permission Group Hierarchy table
export const permissionGroupHierarchy = pgTable('permission_group_hierarchy', {
  tenantId: char('tenant_id', { length: 26 }).references(() => tenants.id, { onDelete: 'cascade' }),
  childGroupId: char('child_group_id', { length: 26 }).notNull().references(() => permissionGroups.id, { onDelete: 'cascade' }),
  parentGroupId: char('parent_group_id', { length: 26 }).notNull().references(() => permissionGroups.id, { onDelete: 'cascade' }),
  grantedAt: timestamp('granted_at', { withTimezone: true }).notNull().defaultNow(),
  grantedBy: char('granted_by', { length: 26 }).references(() => users.id, { onDelete: 'set null' }),
  ...addAuditFields(),
}, (table) => {
  return {
    pk: primaryKey({ columns: [table.tenantId, table.childGroupId, table.parentGroupId] }),
    childGroupIdIdx: index('idx_permission_group_hierarchy_child_group_id').on(table.childGroupId),
    parentGroupIdIdx: index('idx_permission_group_hierarchy_parent_group_id').on(table.parentGroupId),
    grantedByIdx: index('idx_permission_group_hierarchy_granted_by').on(table.grantedBy),
  };
});

// Role Time Constraints table
export const roleTimeConstraints = pgTable('role_time_constraints', {
  id: char('id', { length: 26 }).primaryKey().$defaultFn(generateUlid),
  tenantId: char('tenant_id', { length: 26 }).references(() => tenants.id, { onDelete: 'cascade' }),
  roleId: char('role_id', { length: 26 }).notNull().references(() => roles.id, { onDelete: 'cascade' }),
  userId: char('user_id', { length: 26 }).references(() => users.id, { onDelete: 'cascade' }),
  startTime: timestamp('start_time'),
  endTime: timestamp('end_time'),
  daysOfWeek: varchar('days_of_week', { length: 50 }), // e.g., "1,2,3,4,5" for weekdays
  timeOfDayStart: varchar('time_of_day_start', { length: 10 }), // e.g., "09:00"
  timeOfDayEnd: varchar('time_of_day_end', { length: 10 }), // e.g., "17:00"
  description: text('description'),
  active: boolean('active').default(true),
  priority: integer('priority').default(0),
  timezone: varchar('timezone', { length: 50 }).default('UTC'),
  ...addAuditFields(),
}, (table) => {
  return {
    tenantIdIdx: index('idx_role_time_constraints_tenant_id').on(table.tenantId),
    roleIdIdx: index('idx_role_time_constraints_role_id').on(table.roleId),
    userIdIdx: index('idx_role_time_constraints_user_id').on(table.userId),
    startTimeIdx: index('idx_role_time_constraints_start_time').on(table.startTime),
    endTimeIdx: index('idx_role_time_constraints_end_time').on(table.endTime),
    activeIdx: index('idx_role_time_constraints_active').on(table.active),
    priorityIdx: index('idx_role_time_constraints_priority').on(table.priority),
    daysOfWeekIdx: index('idx_role_time_constraints_days_of_week').on(table.daysOfWeek),
  };
});

// Permission Audit Log table
export const permissionAuditLog = pgTable('permission_audit_log', {
  id: char('id', { length: 26 }).primaryKey().$defaultFn(generateUlid),
  tenantId: char('tenant_id', { length: 26 }).references(() => tenants.id, { onDelete: 'set null' }),
  userId: char('user_id', { length: 26 }).references(() => users.id, { onDelete: 'set null' }),
  action: varchar('action', { length: 50 }).notNull(), // e.g., "check", "grant", "revoke"
  permissionName: varchar('permission_name', { length: 100 }),
  roleName: varchar('role_name', { length: 100 }),
  resourceId: char('resource_id', { length: 100 }),
  resourceType: varchar('resource_type', { length: 100 }),
  success: boolean('success').notNull(),
  context: jsonb('context').$type<Record<string, any>>(),
  timestamp: timestamp('timestamp').defaultNow(),
  ipAddress: varchar('ip_address', { length: 50 }),
  userAgent: varchar('user_agent', { length: 255 }),
  permissionId: char('permission_id', { length: 26 }).references(() => permissions.id, { onDelete: 'set null' }),
  roleId: char('role_id', { length: 26 }).references(() => roles.id, { onDelete: 'set null' }),
  targetUserId: char('target_user_id', { length: 26 }).references(() => users.id, { onDelete: 'set null' }),
  ...addAuditFields(),
}, (table) => {
  return {
    tenantIdIdx: index('idx_permission_audit_log_tenant_id').on(table.tenantId),
    userIdIdx: index('idx_permission_audit_log_user_id').on(table.userId),
    actionIdx: index('idx_permission_audit_log_action').on(table.action),
    timestampIdx: index('idx_permission_audit_log_timestamp').on(table.timestamp),
    successIdx: index('idx_permission_audit_log_success').on(table.success),
    permissionIdIdx: index('idx_permission_audit_log_permission_id').on(table.permissionId),
    roleIdIdx: index('idx_permission_audit_log_role_id').on(table.roleId),
    targetUserIdIdx: index('idx_permission_audit_log_target_user_id').on(table.targetUserId),
    resourceIdIdx: index('idx_permission_audit_log_resource_id').on(table.resourceId),
    resourceTypeIdx: index('idx_permission_audit_log_resource_type').on(table.resourceType),
  };
});

// Services table
export const services = pgTable('services', {
  id: char('id', { length: 26 }).primaryKey().$defaultFn(generateUlid),
  tenantId: char('tenant_id', { length: 26 }).references(() => tenants.id, { onDelete: 'cascade' }),
  name: varchar('name', { length: 100 }).notNull(),
  description: text('description'),
  category: varchar('category', { length: 50 }).notNull(),
  icon: varchar('icon', { length: 100 }),
  color: varchar('color', { length: 20 }),
  status: varchar('status', { length: 50 }).default('active').notNull(),
  metadata: jsonb('metadata').$type<Record<string, any>>().default({}),
  order: integer('order').default(0),
  ...addAuditFields(),
}, (table) => {
  return {
    tenantIdIdx: index('idx_services_tenant_id').on(table.tenantId),
    nameIdx: index('idx_services_name').on(table.name),
    categoryIdx: index('idx_services_category').on(table.category),
    statusIdx: index('idx_services_status').on(table.status),
    uniqueNamePerTenant: uniqueIndex('unique_service_name_tenant_id').on(table.name, table.tenantId),
  };
});

// Projects table
export const projects = pgTable('projects', {
  id: char('id', { length: 26 }).primaryKey().$defaultFn(generateUlid),
  tenantId: char('tenant_id', { length: 26 }).references(() => tenants.id, { onDelete: 'cascade' }),
  name: varchar('name', { length: 100 }).notNull(),
  description: text('description'),
  imageUrl: varchar('image_url', { length: 255 }),
  imageAlt: varchar('image_alt', { length: 255 }),
  status: varchar('status', { length: 50 }).default('active').notNull(),
  priority: integer('priority').default(0),
  startDate: timestamp('start_date', { withTimezone: true }),
  endDate: timestamp('end_date', { withTimezone: true }),
  completedAt: timestamp('completed_at', { withTimezone: true }),
  tags: jsonb('tags').default('[]'),
  metadata: jsonb('metadata').$type<Record<string, any>>().default({}),
  ...addAuditFields(),
}, (table) => {
  return {
    tenantIdIdx: index('idx_projects_tenant_id').on(table.tenantId),
    nameIdx: index('idx_projects_name').on(table.name),
    statusIdx: index('idx_projects_status').on(table.status),
    priorityIdx: index('idx_projects_priority').on(table.priority),
    uniqueNamePerTenant: uniqueIndex('unique_project_name_tenant_id').on(table.name, table.tenantId),
  };
});

// Project Services (many-to-many relationship)
export const projectServices = pgTable('project_services', {
  projectId: char('project_id', { length: 26 }).notNull().references(() => projects.id, { onDelete: 'cascade' }),
  serviceId: char('service_id', { length: 26 }).notNull().references(() => services.id, { onDelete: 'cascade' }),
  ...addAuditFields(),
}, (table) => {
  return {
    pk: primaryKey(table.projectId, table.serviceId),
  };
});

// Define Service type
export type Service = typeof services.$inferSelect;
export type NewService = typeof services.$inferInsert;

// Define Project type
export type Project = typeof projects.$inferSelect;
export type NewProject = typeof projects.$inferInsert;

// Define ProjectService type
export type ProjectService = typeof projectServices.$inferSelect;
export type NewProjectService = typeof projectServices.$inferInsert;