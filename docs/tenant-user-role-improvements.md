# Tenant, User, and Role Improvements

This document outlines the improvements made to the tenant, user, and role features in HonoBP.

## Tenant Hierarchy

We've implemented a hierarchical tenant structure, allowing tenants to have parent-child relationships. This enables:

- **Organization Modeling**: Create organizational structures with parent companies and subsidiaries
- **Settings Inheritance**: Child tenants can inherit settings from parent tenants
- **Role and Permission Inheritance**: Child tenants can inherit roles and permissions from parent tenants

### Key Features

- **Parent-Child Relationships**: Tenants can have parent and child tenants
- **Settings Inheritance**: Child tenants can inherit settings from parent tenants
- **Inheritance Control**: Toggle inheritance with the `inheritSettings` flag
- **Tree Traversal**: API endpoints to get ancestors, descendants, and full tenant trees
- **Root Tenants**: API endpoint to get all root tenants (tenants without parents)

### API Endpoints

- `GET /tenants/:tenantId/children` - Get child tenants
- `GET /tenants/:tenantId/ancestors` - Get ancestor tenants
- `GET /tenants/:tenantId/tree` - Get full tenant tree (ancestors and descendants)
- `GET /tenants/roots` - Get all root tenants

## Tenant-Specific User Attributes

Users can now have tenant-specific attributes, allowing for different user configurations across tenants.

### Key Features

- **Tenant-Specific User Status**: Users can have different statuses in different tenants
- **Custom Attributes**: Store tenant-specific user attributes as JSON
- **Display Customization**: Customize user display name, description, color, and icon per tenant
- **User Ordering**: Control user display order within tenants

### API Methods

- `getUserTenants(userId)` - Get all tenants a user belongs to with attributes
- `addUserToTenant(userId, tenantId, options)` - Add a user to a tenant with attributes
- `updateUserTenantAttributes(userId, tenantId, attributes)` - Update user attributes for a tenant
- `getUserTenantAttributes(userId, tenantId)` - Get user attributes for a tenant
- `updateUserTenantStatus(userId, tenantId, status)` - Update user status for a tenant

## Enhanced Feature Flags with Inheritance

Feature flags now support inheritance from parent tenants, allowing for centralized feature management.

### Key Features

- **Hierarchical Feature Flags**: Child tenants can inherit feature flags from parent tenants
- **Override Control**: Child tenants can override parent feature flags
- **Propagation**: Propagate feature flag changes to child tenants
- **Inheritance Visibility**: View which features are overridden from parent

### API Methods

- `getTenantFeatureFlags(tenantId, includeInherited)` - Get all feature flags for a tenant
- `getTenantFeatureFlag(tenantId, featureKey, includeInherited)` - Get a specific feature flag
- `isFeatureEnabled(tenantId, featureKey, defaultValue)` - Check if a feature is enabled
- `getFeatureConfig(tenantId, featureKey)` - Get feature configuration
- `getOverriddenFeatures(tenantId)` - Get features that are overridden from parent
- `resetFeatureFlag(tenantId, featureKey)` - Reset feature flag to inherit from parent
- `propagateFeatureFlag(tenantId, featureKey, force)` - Propagate feature flag to child tenants

## Cross-Tenant Role Inheritance

Roles can now be inherited across tenants, allowing for centralized role management.

### Key Features

- **Cross-Tenant Role Lookup**: Find roles in parent tenants if not found in current tenant
- **Role Inheritance**: Inherit roles from parent tenants
- **Permission Inheritance**: Inherit permissions from parent tenant roles
- **Role Copying**: Copy roles from one tenant to another
- **Role Synchronization**: Keep roles in sync with parent tenant

### API Methods

- `getTenantRoles(tenantId, includeInherited)` - Get all roles for a tenant
- `getRoleByName(roleName, tenantId)` - Get a role by name, optionally from a specific tenant
- `createRole(roleData)` - Create a new role with optional tenant ID
- `updateRole(roleId, roleData)` - Update a role
- `copyTenantRoles(sourceTenantId, targetTenantId)` - Copy roles from one tenant to another
- `inheritRolesFromParentTenant(tenantId)` - Inherit roles from parent tenant

## Database Schema Changes

The following database schema changes were made to support these improvements:

1. **Tenants Table**:
   - Added `parent_id` column to reference parent tenant
   - Added `inherit_settings` column to control settings inheritance

2. **User Tenants Table**:
   - Added `attributes` column to store tenant-specific user attributes
   - Added `status` column to store user status in tenant
   - Added `updated_at` column to track when user-tenant relationship was last updated

## Migration

A migration file (`0001_grey_wendell_rand.sql`) was created to apply these schema changes. 