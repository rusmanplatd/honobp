# Tenant Feature Documentation

## Overview

The tenant feature provides multi-tenancy support for the application. It allows for isolation of data and resources between different tenants, and provides a way to customize the application for each tenant.

## Features

### Tenant Management

- **Create, Read, Update, Delete (CRUD)** operations for tenants
- **Domain-based tenant identification** - Tenants can be identified by their domain
- **Subdomain support** - Tenants can be accessed via subdomains
- **Tenant status** - Tenants can be activated or deactivated
- **Tenant settings** - Custom settings for each tenant
- **Tenant metadata** - Additional metadata for each tenant
- **Tenant branding** - Custom branding options for each tenant
- **Tenant usage tracking** - Track and limit tenant usage
- **Feature flags** - Enable/disable features per tenant
- **Rate limiting** - Custom rate limits per tenant
- **Tenant analytics** - Usage analytics and insights
- **Tenant onboarding** - Guided onboarding process for new tenants

### Tenant Role Templates

- **Role templates** - Define reusable role templates for tenants
- **Default roles** - Automatically apply default roles to new tenants
- **Permission management** - Manage permissions for tenant roles
- **Role application** - Apply role templates to existing tenants

### Tenant Isolation

- **Data isolation** - Each tenant's data is isolated from other tenants
- **Resource isolation** - Resources are scoped to a tenant
- **Tenant-specific settings** - Settings can be customized per tenant
- **API rate limiting** - Each tenant can have custom rate limits

## API Endpoints

### Tenant Management

- `GET /tenants` - Get all tenants
- `GET /tenants/:id` - Get tenant by ID
- `POST /tenants` - Create a new tenant
- `PUT /tenants/:id` - Update a tenant
- `DELETE /tenants/:id` - Delete a tenant

### Tenant Settings

- `GET /tenants/:id/settings` - Get tenant settings
- `PUT /tenants/:id/settings` - Update tenant settings

### Tenant Metadata

- `GET /tenants/:id/metadata` - Get tenant metadata
- `PUT /tenants/:id/metadata` - Update tenant metadata

### Tenant Branding

- `GET /tenants/:id/branding` - Get tenant branding
- `PUT /tenants/:id/branding` - Update tenant branding

### Tenant Usage

- `GET /tenants/:id/usage` - Get tenant usage statistics
- `PUT /tenants/:id/usage/quota` - Update tenant usage quota
- `POST /tenants/:id/usage/reset` - Reset tenant usage count

### Tenant Status

- `POST /tenants/:id/activate` - Activate a tenant
- `POST /tenants/:id/deactivate` - Deactivate a tenant

### Tenant Feature Flags

- `GET /tenants/:id/features` - Get tenant feature flags
- `PUT /tenants/:id/features` - Update tenant feature flags

### Tenant Rate Limits

- `GET /tenants/:id/rate-limits` - Get tenant rate limits
- `PUT /tenants/:id/rate-limits` - Update tenant rate limits

### Tenant Analytics

- `GET /tenants/:id/analytics` - Get tenant analytics data with filtering options

### Tenant Onboarding

- `POST /tenants/:id/onboarding/start` - Start tenant onboarding process
- `GET /tenants/:id/onboarding/status` - Get tenant onboarding status
- `POST /tenants/:id/onboarding/steps/:stepId/complete` - Complete onboarding step

### Tenant Role Templates

- `GET /tenant-templates` - Get all role templates
- `GET /tenant-templates/:id` - Get role template by ID
- `POST /tenant-templates` - Create a new role template
- `PUT /tenant-templates/:id` - Update a role template
- `DELETE /tenant-templates/:id` - Delete a role template
- `POST /tenant-templates/:id/apply/:tenantId` - Apply role template to tenant

## Middleware

The tenant feature includes several middleware functions to help with tenant identification and isolation:

- `tenantMiddleware` - Detects and sets the tenant based on the domain
- `requireTenantMiddleware` - Ensures a tenant is present
- `requireActiveTenantMiddleware` - Ensures the tenant is active
- `trackTenantUsageMiddleware` - Tracks tenant usage
- `setTenantFromParamMiddleware` - Sets the tenant from a request parameter
- `setTenantFromHeaderMiddleware` - Sets the tenant from a request header
- `rateLimitMiddlewareWithTenant` - Applies tenant-specific rate limits

## Utilities

### Tenant Utilities

- `getTenantId` - Get the tenant ID from the context
- `getTenant` - Get the tenant from the context
- `isTenantSpecific` - Check if the request is for a specific tenant
- `getDefaultTenantDomain` - Get the default tenant domain
- `getTenantSetting` - Get a tenant-specific setting
- `getTenantIdFromResource` - Get the tenant ID from a resource name
- `getTenantFeatureFlag` - Check if a feature is enabled for a tenant

### Tenant Isolation Utilities

- `applyTenantIsolation` - Apply tenant isolation to a database query
- `applyTenantIsolationFromContext` - Apply tenant isolation from context
- `prepareTenantData` - Prepare data for insertion with tenant ID
- `prepareTenantDataFromContext` - Prepare data from context
- `isResourceOwnedByTenant` - Check if a resource belongs to a tenant
- `isResourceOwnedByContextTenant` - Check if a resource belongs to the context tenant

## Feature Flags

Tenant feature flags allow you to enable or disable specific features for each tenant. This is useful for:

- **Feature rollouts** - Gradually roll out new features to tenants
- **Premium features** - Enable features only for tenants on premium plans
- **Beta testing** - Allow specific tenants to test new features
- **Customization** - Let tenants choose which features they want to use

Feature flags are stored in the tenant settings as a JSON object:

```json
{
  "features": {
    "mfa": true,
    "sso": true,
    "api_access": true,
    "advanced_analytics": false,
    "custom_branding": true
  }
}
```

## Rate Limiting

Tenant-specific rate limiting allows you to set different API rate limits for each tenant. This is useful for:

- **Fair usage** - Ensure no single tenant can overload the system
- **Tiered plans** - Provide different rate limits based on tenant subscription
- **Resource allocation** - Allocate resources based on tenant needs

Rate limits are stored in the tenant settings as a JSON object:

```json
{
  "rateLimits": {
    "enabled": true,
    "requestsPerMinute": 60,
    "requestsPerHour": 1000,
    "requestsPerDay": 10000,
    "overrideGlobalLimits": true,
    "pathSpecificLimits": {
      "/api/users": {
        "requestsPerMinute": 30
      },
      "/api/products": {
        "requestsPerMinute": 100
      }
    }
  }
}
```

## Tenant Analytics

The tenant analytics feature provides insights into tenant usage patterns. Analytics data includes:

- **Usage statistics** - Total requests, average response time, error rate
- **Active users** - Number of active users in the tenant
- **Request breakdown** - Requests by path, method, and time period
- **Top users** - Most active users in the tenant

## Tenant Onboarding

The tenant onboarding feature provides a structured way to set up new tenants. It includes:

- **Customizable steps** - Define the steps needed for tenant setup
- **Progress tracking** - Track completion of onboarding steps
- **Step data** - Store data collected during each step
- **Welcome emails** - Automatically send welcome emails to new tenants
- **Admin setup** - Configure admin users for new tenants

Default onboarding steps include:

1. Setup Tenant Profile
2. Invite Users
3. Configure Branding
4. Setup Permissions
5. Configure Features

## Caching

The tenant feature includes caching to improve performance:

- Tenant data is cached for 5 minutes
- Tenant cache is automatically invalidated when tenant data is updated
- Separate caches for tenant ID and domain lookups

## Database Schema

The tenant table includes the following fields:

- `id` - Primary key
- `name` - Tenant name
- `domain` - Tenant domain (unique)
- `settings` - Tenant settings (JSON)
- `status` - Tenant status (active/inactive)
- `metadata` - Tenant metadata (JSON)
- `branding` - Tenant branding options (JSON)
- `usageQuota` - Maximum usage allowed for tenant
- `usageCount` - Current usage count
- `lastActivityAt` - Last activity timestamp
- `createdAt` - Creation timestamp
- `updatedAt` - Last update timestamp

## Role Templates

The tenant role templates table includes the following fields:

- `id` - Primary key
- `name` - Template name
- `description` - Template description
- `permissions` - List of permissions (JSON array)
- `isDefault` - Whether to apply to new tenants
- `createdAt` - Creation timestamp
- `updatedAt` - Last update timestamp

## Branding Options

Tenant branding allows customization of the application's appearance for each tenant. The branding JSON object can include:

- `logo` - Tenant logo URL
- `favicon` - Tenant favicon URL
- `primaryColor` - Primary brand color
- `secondaryColor` - Secondary brand color
- `accentColor` - Accent color
- `fontFamily` - Custom font family
- `customCss` - Custom CSS styles
- `loginBackgroundImage` - Login page background image
- `emailTemplate` - Email template customization

## Usage Tracking

Tenant usage tracking allows monitoring and limiting resource usage:

- **Usage Count** - Tracks API calls or resource usage
- **Usage Quota** - Optional limit on total usage
- **Last Activity** - Tracks when the tenant was last active
- **Usage Reset** - Ability to reset usage counters
- **Usage Reporting** - API to get usage statistics 